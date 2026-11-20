# 6. Datenhoheit, Löschkonzept und Migration auf eigene Infrastruktur

## 6.1 Projekt-Lebenszyklus

```mermaid
stateDiagram-v2
  [*] --> active
  active --> on_hold
  on_hold --> active
  active --> completed: Projekt abschließen (lead)
  completed --> active: wieder öffnen
  completed --> deletion_pending: Löschung veranlassen\n(nur nach erfolgreichem Export\noder ausdrücklichem Verzicht)
  deletion_pending --> completed: innerhalb Karenzzeit widerrufen
  deletion_pending --> deleted: Job nach Karenzzeit (Standard 14 Tage)
  deleted --> [*]
```

Beim Abschluss: offene Anfragen werden geschlossen, Dateifreigaben widerrufen, der Kunde erhält einen Hinweis auf Export und Löschung.
Erinnerung nach 90 Tagen Inaktivität eines abgeschlossenen Projekts; automatische Löschung nach einer vereinbarten Frist (*offen, z. B. 12 Monate nach Abschluss*).

## 6.2 Export

- Hintergrundjob erzeugt ein ZIP:
  - `project.json` – vollständiger strukturierter Export (Projekt, Länder, Drehorte, Phasenverlauf, Anforderungen, Matches, Anfragen inkl. Snapshots und Nachrichten, Finanzen nur wenn der Anfordernde berechtigt ist)
  - `csv/*.csv` – je Entität eine Datei (UTF-8, Semikolon-Option für Excel)
  - `files/…` – alle zum Projekt gespeicherten Dateien
  - `manifest.json` – Schema-Version, Zeitpunkt, SHA-256 jeder Datei, **Vollständigkeitsprüfung** (Anzahl Datensätze je Tabelle in DB vs. im Export)
- JSON-Format ist versioniert und dokumentiert (JSON Schema in `docs/export-format/`), damit es auch in anderen Tools nutzbar ist.
- Download-Link 7 Tage gültig, danach wird die Exportdatei gelöscht (`data_exports.status = expired`).

## 6.3 Löschkonzept

| Datenbereich | Vorgehen | Frist |
|---|---|---|
| Aktive Projektdaten (Postgres) | Hard Delete per Kaskade nach Karenzzeit; kein „Soft Delete für immer“ | Karenzzeit 14 Tage |
| Dateien (Objektspeicher) | Löschung aller Objekte unter `projects/{id}/`; Abgleich Metadaten ↔ Speicher | gleichzeitig |
| An Anbieter übermittelte Snapshots | werden mit dem Projekt gelöscht; Anbieter wird informiert, dass die Anfrage beendet ist. Was der Anbieter außerhalb der Plattform gespeichert hat, liegt in dessen Verantwortung (Hinweis im Freigabedialog) | gleichzeitig |
| Exporte | laufen automatisch ab | 7 Tage |
| Backups / PITR | werden nicht einzeln bearbeitet, sondern **laufen aus**: Backup-Aufbewahrung begrenzt (z. B. 30 Tage). `deletion_requests.backup_purge_after` dokumentiert, ab wann die Daten auch aus Backups verschwunden sind. Bei Wiederherstellung eines Backups werden alle seitdem ausgeführten Löschanträge erneut angewendet (Runbook). | ≤ 30 Tage |
| Logs / Monitoring | keine Inhaltsdaten; Logs rollieren | ≤ 30 Tage |
| Audit-Log | nur IDs/Aktionen, keine Inhalte | 12 Monate |
| Löschnachweis (`deletion_requests`) | bleibt ohne Inhaltsdaten bestehen: wer, wann, was (Anzahl Datensätze/Dateien), Backup-Ablaufdatum | gemäß Rechtsberatung |
| Gesetzliche Aufbewahrung (Rechnungen, Provisionsabrechnungen) | liegen **nicht** im Projektbereich, sondern im Abrechnungsbereich der Plattform; enthalten nur abrechnungsnötige Angaben | handels-/steuerrechtliche Fristen (zu prüfen) |

Status `blocked_retention`: falls rechtlich eine Aufbewahrung greift, werden nur die betroffenen Mindestdaten gesperrt (nicht mehr sichtbar), alles andere gelöscht.

**Hinweis:** Konkrete Fristen und die Einordnung (Art. 17 DSGVO, AVV mit Kunden, Aufbewahrungspflichten) müssen vor dem Livegang juristisch bestätigt werden.

## 6.4 Backups & Wiederherstellung

- Start (Supabase Pro): tägliche Backups + optional Point-in-Time-Recovery (7 Tage).
- **Zusätzlich plattformunabhängig:** nächtlicher `pg_dump` (verschlüsselt mit age/GPG) in einen separaten EU-Objektspeicher, Aufbewahrung 30 Tage, plus Sicherung des Datei-Buckets.
- Monatlicher **Wiederherstellungstest** (automatisiert): Dump in frisches Postgres-Container laden, Migrationen prüfen, Smoke-Tests ausführen – das ist gleichzeitig der Migrationstest.

## 7. Migration auf eigene Infrastruktur

### Zielbild

| | Startphase | Später |
|---|---|---|
| Datenbank | Supabase Cloud (PostgreSQL 16, Frankfurt) | Eigener Server mit PostgreSQL 16 (+ pgBackRest/WAL-G, ggf. Replica) |
| Dateien | Supabase Storage (S3-API) oder Hetzner Object Storage | MinIO / Garage / Ceph auf eigener Hardware |
| App | Vercel (EU) oder Container auf Hetzner | Container auf eigenem Server (Docker/Coolify, später k8s) |
| Auth | in der eigenen DB (Better Auth) | unverändert |
| Jobs | pg-boss in Postgres | unverändert |

### Was die Migration einfach macht (Regeln für die Entwicklung)

1. Nur Standard-Postgres-Features (+ `pgcrypto` falls nötig); keine Supabase-Edge-Functions, keine Realtime, kein `auth.*`-Schema, keine Storage-Policies in der Geschäftslogik.
2. Gesamter DB-Zugriff über `src/infra/db`; Dateien über `FileStorage`; E-Mail über `Mailer`.
3. Konfiguration ausschließlich über Umgebungsvariablen: `DATABASE_URL`, `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `SMTP_URL`, `APP_ENCRYPTION_KEY`, `AUTH_SECRET`.
4. Migrationen sind reines SQL und laufen in CI gegen ein **Vanilla-Postgres-Container** – nicht gegen Supabase. Bricht etwas außerhalb von Supabase, schlägt CI fehl.
5. `docker-compose.selfhost.yml` wird von Anfang an mitgepflegt.

### Migrationsablauf (Runbook, Kurzfassung)

1. Zielserver bereitstellen (Postgres 16, Objektspeicher, Container-Runtime, TLS).
2. Gleiche Migrationen auf leerer Ziel-DB ausführen → Schema-Vergleich (`migra`/`pg_dump --schema-only` diff).
3. Probelauf: `pg_dump --data-only` aus Supabase → Import ins Ziel; Dateien per `rclone sync` kopieren; Smoke- und RLS-Tests.
4. Wartungsfenster: App in Read-only-Modus, finaler Dump + `rclone sync`, Prüfsummen und Zeilenzahlen vergleichen.
5. Umgebungsvariablen umstellen, App neu starten, DNS umschalten.
6. 30 Tage Parallelbetrieb des alten Projekts nur als Rückfalloption, danach Supabase-Projekt und dortige Backups löschen und im Löschnachweis dokumentieren.

Erwartete Ausfallzeit bei MVP-Datenmenge: < 1 Stunde. Ausführliches Runbook entsteht in Phase 9 (`docs/runbooks/migration.md`).
