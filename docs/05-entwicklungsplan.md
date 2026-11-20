# 7. Entwicklungsplan

Jede Phase endet mit einer **Abnahme durch dich**, bevor die nächste beginnt.

| Phase | Arbeitsschritte | Ergebnis / Abnahmekriterium |
|---|---|---|
| **1 Architektur & Datenmodell** | Anforderungsanalyse · Architektur · ERD · Sicherheits-, Lösch-, Migrationskonzept · offene Entscheidungen | Diese Dokumente, freigegeben ✅ *(jetzt)* |
| **2 Datenbank & Auth** | Git-Repo + CI · Next.js-Grundgerüst · docker-compose (Postgres, MinIO) · Drizzle + SQL-Migrationen für alle Tabellen · RLS-Policies + Mandanten-Tests · Better Auth (Registrierung, Login, E-Mail-Verifizierung, 2FA) · Firmen anlegen, Mitglieder einladen · Audit-Log-Grundlage · Seeds (Phasen, Kategorien) | Login funktioniert lokal *und* gegen Supabase; CI beweist Mandantentrennung auf Vanilla-Postgres |
| **3 Projektverwaltung** | Projekt anlegen/bearbeiten (Wizard: Art, Genre, Länder, Drehorte, Zeitraum, Budgetspanne) · Projektmitglieder & Rollen · Finanzbereich mit separater Berechtigung + Feldverschlüsselung · Projektliste | Projekte vollständig pflegbar; Finanzdaten für Unberechtigte nachweislich unsichtbar |
| **4 Phasen & Bedarfserkennung** | Phasenleiste + Verlauf · Aufgaben/Anforderungen (CRUD, Fristen, Status) · `need_rules` mit Bedingungs-Schema · `RuleBasedNeedDetector` · Vorschläge übernehmen/verwerfen · Admin-UI für Regeln · Startregelwerk (~30 Regeln) | Briefbeispiel (DE+ES, 800k, Pre-Production) liefert die erwarteten 6 Bedarfe mit Begründung (Unit-Test) |
| **5 Services & Anbieter** | Servicekatalog-Seiten · Anbieterprofile (Regionen, Leistungen, Qualifikationen) · `data_sources` + Herkunftsanzeige · Admin-Kuration + Verifizierung · Anbieter-Selbstregistrierung & Profilpflege · Adapter-Schnittstelle für externe Quellen (erst ein CSV-Import-Adapter) | Mit 5–10 echten Partnern startfähig; jeder Anbieter zeigt Quelle + Aktualisierungsdatum |
| **6 Matching & Vermittlung** | Matching-Engine mit Score + Begründungen · Shortlist · Freigabedialog (Feldauswahl, Budget standardmäßig aus) · Anfragen senden, Anbieter-Posteingang, Nachrichten · Status-Workflow · E-Mail-Benachrichtigungen · zeitlich begrenzte Dateifreigaben · Rückmeldung/Outcome | End-to-End-Test: Bedarf → Match → Anfrage → Antwort; Anbieter sieht ausschließlich den Snapshot |
| **7 Dashboard & Design** | Dashboard (Phase, Status, offene Aufgaben, nächste Schritte, laufende Vermittlungen) · Designsystem finalisieren · Responsive · Leere Zustände/Onboarding · DE/EN (falls entschieden) · Plan-/Feature-Flags (free/premium) | UI-Review mit dir; Lighthouse-Barrierefreiheit ≥ 90 |
| **8 Export, Datenschutz, Sicherheit testen** | Projektabschluss-Flow · Export-Job (JSON, CSV, Dateien, Manifest) · Löschantrag mit Karenzzeit, Löschjob, Löschnachweis · Backup-Job + automatisierter Restore-Test · Security-Review (Rechte, RLS, OWASP-Checkliste) · Datenschutzseiten | Export ist vollständig (Manifest-Abgleich); nach Löschung keine Restdaten in DB/Speicher (automatischer Test) |
| **9 Deployment & Dokumentation** | Produktion (Supabase EU + App-Hosting) · Domains, TLS, Monitoring · Staging-Umgebung · Datenbankdoku (generiert aus Schema) · Betriebs- und **Migrations-Runbook** · Probe-Migration auf einen Testserver | Live-MVP; Probe-Migration einmal erfolgreich durchgeführt |

**Grobe Aufwandsschätzung** (eine Person mit KI-Unterstützung): Phase 2–3 je ~1–2 Wochen, 4–6 je ~2 Wochen,
7–9 je ~1–2 Wochen → MVP in etwa **3–4 Monaten**. Stark abhängig vom Umfang von Design und Anbieter-Selbstregistrierung.

**Bewusst nicht im MVP:** Zahlungsabwicklung, KI-Bedarfserkennung, SSO, Kalender-/Zeitplanung, umfangreiche Dokumentenverwaltung, öffentliche Anbietersuche ohne Projektbezug.

**Laufende Betriebskosten Start (Richtwerte):** Supabase Pro ~25 $/Monat · App-Hosting 0–20 €/Monat · Objektspeicher ~5 € · E-Mail 0–15 € · Domain → ca. **40–70 €/Monat**.
