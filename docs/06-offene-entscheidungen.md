# Offene technische Entscheidungen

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
| E6 | Umfang der anwendungsseitigen Verschlüsselung (nur Finanzfelder vs. auch Projektbeschreibungen/Nachrichten) | **Nur Finanzfelder** – Verschlüsselung erschwert Suche und Export; Rest durch RLS + Datenträgerverschlüsselung. |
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
