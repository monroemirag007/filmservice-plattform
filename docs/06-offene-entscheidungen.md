# Entscheidungen

## Getroffen

| Datum | # | Entscheidung |
|---|---|---|
| 18.11.2026 | E1–E5 | Empfehlungen angenommen: Better Auth · Hetzner + Coolify · Hetzner Object Storage · DE + EN · Budget-Spanne + optional exakt |
| 18.11.2026 | Design | Gestaltung aus dem Lovable-Entwurf übernommen (nur Design, kein Lovable-Code) |
| 18.11.2026 | R5 (teilweise) | Name **„Cinematic Sense“**; Marken- und Domainprüfung steht noch aus |
| 18.11.2026 | Schrift | Helle Schrift hellgrau statt creme |
| 21.11.2026 | Google-Login | **Nicht im MVP**, später optional |
| 21.11.2026 | Skills | Welle 1 installiert: Postgres Best Practices, shadcn/ui, Vercel React Best Practices |
| 21.11.2026 | E6 | Nur Finanzfelder zusätzlich anwendungsseitig verschlüsselt |
| 21.11.2026 | Pläne | Free = 1 aktives Projekt, Premium (29,90 €/Monat) = 10, Business = unbegrenzt |
| 21.11.2026 | Projektfelder | Freigegeben: mehrere Genres, Budget „noch offen“, geplante Auswertung |
| 21.11.2026 | Phase 3 | Abgenommen |
| 21.11.2026 | Regelwerk | 34 Startregeln der Bedarfserkennung fachlich geprüft, unverändert freigegeben |
| 21.11.2026 | Verifizierung | Fünf Pflichtkriterien: Unternehmensidentität, fachliche Qualifikation, Branchenrelevanz, rechtliche und wirtschaftliche Seriosität, professionelle Zusammenarbeit |
| 21.11.2026 | Startbereiche | Medienrecht, Filmversicherung, Steuerberatung, Förderberatung, Equipment, Locations, Postproduktion, Produktionsdienstleister, Distribution, Film Commission |
| 21.11.2026 | E7, E9 | Selbstregistrierung mit Freigabe; Partner nur gekennzeichnet, kein Ranking-Vorteil |
| 21.11.2026 | E8 | Nachrichtenverlauf auf der Plattform (Anbieter mit Konto); ohne Konto per E-Mail mit direktem Antwortweg |
| 21.11.2026 | E10 | Dateifreigaben verschoben, bis der Dateispeicher (Ersatz für MinIO) gewählt ist |
| 21.11.2026 | Phase 6 | Abgenommen |
| 21.11.2026 | Englisch (E4, technisch) | Eigene kleine i18n-Lösung ohne Zusatzpaket (`src/i18n`): Deutsch ist Quelle, Englisch per Typ erzwungen vollständig. Übersetzt sind App-Rahmen und Dashboard; Sprachumschalter bleibt hinter `FEATURE_ENGLISH_UI=1`, bis alle Seiten übersetzt sind |
| 21.11.2026 | Plan-Schalter | Funktionen je Plan kommen aus `plans.features` (Datenbank), Vorab-Schalter aus Umgebungsvariablen (`src/lib/features.ts`) |
| 21.11.2026 | Skills Welle 2 | Playwright + axe-core als Browser-Tests (nutzen installiertes Microsoft Edge); Barrierefreiheit wird automatisch geprüft |

## Offen

Sortiert nach Dringlichkeit. **Fett** = meine Empfehlung.

## Vor Phase 2 erforderlich

| # | Frage | Optionen | Empfehlung & Begründung |
|---|---|---|---|
| E1 | Authentifizierung | Supabase Auth · **Better Auth in eigener DB** · Auth.js | Supabase Auth ist bequem, bindet aber Benutzerkonten, Passwort-Hashes und RLS (`auth.uid()`) an Supabase. Better Auth speichert alles in unseren eigenen Tabellen → Umzug ohne Passwort-Reset. Mehraufwand: ca. 2–3 Tage. |
| E2 | App-Hosting Start | Vercel (EU-Region) · **Hetzner Cloud + Coolify (Docker)** | Vercel: am bequemsten, aber US-Anbieter (DSGVO-Transfer, Vendor-Kopplung). Hetzner: ~5–10 €/Monat, deutsche Rechenzentren, identisch zum späteren Selbsthosting. |
| E3 | Dateispeicher Start | Supabase Storage · **Hetzner Object Storage** · AWS S3 (Frankfurt) | Alle S3-kompatibel; Hetzner hält Daten in DE und passt zu E2. |
| E4 | Sprachen | nur DE · **DE + EN ab Start** | Internationale Koproduktionen (z. B. DE/ES) – i18n-Struktur von Anfang an ist billig, spätere Nachrüstung teuer. Inhalte zunächst DE, EN folgt. |
| E5 | Budget-Erfassung | exakter Betrag · nur Spanne · **Spanne für Matching + exakter Betrag optional im Finanzbereich** | Datensparsamkeit: Regeln brauchen nur Bänder. |

## Vor Phase 3 / 5 / 6

| # | Frage | Empfehlung |
|---|---|---|
| E7 | Anbieter im MVP: nur kuratiert oder auch Selbstregistrierung | **Beides, Selbstregistrierung mit Admin-Freigabe** (Status `pending`). |
| E8 | Kommunikation nach Anfrage: Nachrichten auf der Plattform oder Übergabe per E-Mail | **Kurzer Nachrichtenverlauf auf der Plattform**, danach direkter Kontakt – wichtig für Nachvollziehbarkeit der Vermittlung (Provision). |
| E9 | Partnerstatus im Ranking (bezahlte Partner höher?) | **Nur gekennzeichnet, kein Ranking-Bonus im MVP** – Glaubwürdigkeit der Empfehlungen; später transparent als „Partner“ markieren. |
| E10 | Dateiuploads im MVP überhaupt? | **Ja, aber nur an Anfragen, max. 25 MB, Ablauf 30 Tage** – oder komplett weglassen und nur Links zu Kunden-Clouds erlauben. |

## Rechtlich / organisatorisch (nicht technisch, aber blockierend vor Livegang)

| # | Thema |
|---|---|
| R1 | Konkrete Fristen: Karenzzeit Löschung, Auto-Löschung abgeschlossener Projekte, Backup- und Audit-Aufbewahrung |
| R2 | Rollenverteilung DSGVO (Plattform als Auftragsverarbeiter für Projektdaten? eigener Verantwortlicher für Vermittlung?) → AVV-Vorlage |
| R3 | Provisionsmodell: Wie wird ein „Vermittlungserfolg“ nachgewiesen? (bestimmt, welche Daten aufbewahrt werden müssen) |
| R4 | Rechtsgrundlage und Lizenzen für externe Anbieterdatenquellen |
| R5 | Plattformname / Domain (für Repo, E-Mail-Absender, Branding) |
