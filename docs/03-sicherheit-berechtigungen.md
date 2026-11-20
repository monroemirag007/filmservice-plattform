# 5. Sicherheits- und Berechtigungskonzept

## 5.1 Rollenmodell (drei Ebenen)

| Ebene | Rollen | Bedeutung |
|---|---|---|
| Plattform | `platform_admin` | Pflege von Phasen, Servicekategorien, Regeln, Datenquellen, Anbieter-Verifizierung. **Kein** Lesezugriff auf Projektinhalte oder Finanzen (Support nur per zeitlich begrenzter, protokollierter Freigabe durch den Kunden). |
| Unternehmen | `owner`, `admin`, `member` | owner: Abo, Löschung der Firma, Rollenvergabe · admin: Projekte anlegen, Mitglieder einladen · member: nur zugewiesene Projekte |
| Projekt | `lead`, `editor`, `viewer` + Flag `can_view_financials` | lead: Phase ändern, Anfragen senden, Abschluss/Export/Löschung · editor: Anforderungen pflegen · viewer: lesen |

Anbieter-Benutzer (Firma `kind = provider`) sehen ausschließlich: ihr Profil und an sie gerichtete `inquiries`
(nur `shared_snapshot`, Nachrichten, freigegebene Dateien).

### Berechtigungsmatrix (Auszug)

| Aktion | viewer | editor | lead | Firmen-admin | Anbieter | Plattform-admin |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Projekt lesen | ✔ | ✔ | ✔ | ✔ | – | – |
| Finanzen lesen | Flag | Flag | Flag | Flag | – | – |
| Anforderungen bearbeiten | – | ✔ | ✔ | ✔ | – | – |
| Phase wechseln | – | – | ✔ | ✔ | – | – |
| Vermittlungsanfrage senden | – | – | ✔ | ✔ | – | – |
| Export / Löschung veranlassen | – | – | ✔ | ✔ (owner für Firma) | – | – |
| Anfrage beantworten | – | – | – | – | ✔ | – |
| Regeln / Kategorien pflegen | – | – | – | – | – | ✔ |

## 5.2 Mandantentrennung – doppelt abgesichert

1. **Anwendungsebene:** Jeder Repository-Aufruf läuft in `withRequestContext(userId, companyId, fn)`;
   Abfragen filtern immer nach Mandant. Autorisierung zentral in `src/domain/access/policies.ts` (testbar).
2. **Datenbankebene – Row Level Security (Standard-Postgres, portabel):**
   - Die App verbindet sich mit einer Rolle **ohne** `BYPASSRLS`.
   - Pro Transaktion: `SET LOCAL app.user_id = '…'; SET LOCAL app.company_id = '…';`
   - Policies nutzen `current_setting('app.user_id')::uuid` – **nicht** Supabases `auth.uid()`.
     Dadurch funktionieren dieselben Policies auf jedem PostgreSQL.
   - Beispiel `project_financials`: lesbar nur, wenn ein `project_members`-Eintrag mit `can_view_financials = true` existiert.
   - Hintergrundjobs (Export, Löschung) nutzen eine separate Rolle mit eng begrenzten Rechten.
3. **Supabase-spezifisch:** Die Supabase-Data-API (PostgREST) wird nicht genutzt und für das `public`-Schema
   deaktiviert bzw. auf ein leeres Schema gelegt; der `anon`-Key wird nirgends ausgeliefert.

Automatisierte Tests prüfen für jede Tabelle: Benutzer aus Firma A kann Daten aus Firma B weder lesen noch schreiben.

## 5.3 Authentifizierung

- E-Mail + Passwort (Argon2id) mit verpflichtender E-Mail-Verifizierung, optional Magic Link.
- TOTP-2FA; verpflichtend für Firmen-owner und Plattform-admins.
- Sessions als HttpOnly-, Secure-, SameSite=Lax-Cookies; Rotation bei Rechteänderung; Ablauf nach Inaktivität.
- Rate-Limiting für Login/Registrierung/Passwort-Reset (in Postgres, keine Zusatzinfrastruktur).
- Später: SSO (SAML/OIDC) für B2B-Accounts.

## 5.4 Verschlüsselung

| Bereich | Maßnahme |
|---|---|
| Übertragung | TLS 1.2+ überall, HSTS; DB-Verbindung mit `sslmode=require` |
| Ruhende Daten | Datenträgerverschlüsselung des Hosters (Supabase/AWS: AES-256); später LUKS auf eigenem Server |
| Besonders sensible Felder | Anwendungsseitige Verschlüsselung (AES-256-GCM, Envelope-Verfahren) für `project_financials.funding_summary` und `budget_overview`; Schlüssel aus Umgebungsvariable/Secret-Manager, nie in der DB. *Offene Entscheidung: Umfang.* |
| Dateien | Serverseitige Verschlüsselung im Objektspeicher; Zugriff nur über kurzlebige signierte URLs (≤ 15 min), nach Berechtigungsprüfung |
| Exporte | ZIP mit Ablaufdatum (7 Tage), Download nur nach erneuter Authentifizierung |

## 5.5 Kontrolle über geteilte Informationen

- Budget- und Finanzdaten werden **nie automatisch** an Anbieter übermittelt.
- Beim Senden einer Anfrage zeigt ein Freigabedialog alle Felder einzeln (Projektart, Länder, Zeitraum, Phase, Budgetspanne, Beschreibung, Dateien); Standard: nur Projektart, Land, Zeitraum, Bedarf.
- Gespeichert wird `shared_fields` + `shared_snapshot`; der Kunde sieht jederzeit, was welcher Anbieter erhalten hat.
- Dateifreigaben laufen automatisch ab (`expires_at`) und können jederzeit widerrufen werden.

## 5.6 Protokollierung (Audit)

Protokolliert werden: Login/Fehllogin, 2FA-Änderungen, Rollen- und Mitgliedsänderungen, Zugriff auf Finanzdaten,
Senden von Anfragen (welche Felder), Datei-Downloads, Exporte, Löschanträge und -ausführung, Admin-Aktionen.
Keine Inhaltsdaten, IP-Adressen nur gehasht. Aufbewahrung: 12 Monate (*rechtlich zu bestätigen*), danach automatische Löschung per Job.

## 5.7 Geheimnisse & API-Schlüssel

- Alle Schlüssel nur in Umgebungsvariablen / Secret-Store des Hosters, niemals im Repo (`.env.example` ohne Werte, Secret-Scanning in CI).
- API-Schlüssel externer Datenquellen werden nur im Server-Adapter geladen, nie an den Browser.
- Getrennte Schlüssel je Umgebung (dev/staging/prod), dokumentierter Rotationsprozess.

## 5.8 Weitere Maßnahmen

Content-Security-Policy, CSRF-Schutz (Server Actions + SameSite), Eingabevalidierung mit Zod an jeder Grenze,
Dependency-Scanning (Dependabot/Renovate), Least-Privilege-DB-Rollen, getrennte Staging-Datenbank ohne Echtdaten.
