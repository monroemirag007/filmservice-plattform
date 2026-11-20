# 2.–4. Datenmodell: Diagramm, Datenobjekte, Beziehungen

Konventionen: alle Primärschlüssel `uuid` (`gen_random_uuid()`, Standard-Postgres ≥ 13), Zeitstempel `timestamptz`,
Geldbeträge als `bigint` in Cent + `currency char(3)`, Länder als ISO-3166-Codes, Aufzählungen als
`text` + `CHECK` (leichter migrierbar als Postgres-ENUMs). Jede Tabelle hat `created_at`, `updated_at`.
Mandantenbezug über `company_id` bzw. `project_id` – Grundlage für Row Level Security (siehe 03).

## 2. Datenbankdiagramm (ERD)

```mermaid
erDiagram
  users ||--o{ company_memberships : "ist Mitglied"
  companies ||--o{ company_memberships : "hat Mitglieder"
  companies ||--o{ projects : "besitzt"
  companies ||--o| providers : "kann Anbieter sein"
  companies ||--o| company_subscriptions : "hat Plan"
  plans ||--o{ company_subscriptions : ""

  projects ||--o{ project_members : ""
  users ||--o{ project_members : ""
  projects ||--o{ project_countries : ""
  projects ||--o{ project_locations : ""
  projects ||--o| project_financials : "vertraulich, 1:1"
  production_phases ||--o{ projects : "aktuelle Phase"
  projects ||--o{ project_phase_history : ""
  production_phases ||--o{ project_phase_history : ""

  projects ||--o{ requirements : "Aufgaben & Anforderungen"
  production_phases ||--o{ requirements : ""
  service_categories ||--o{ requirements : "benötigter Service"
  need_rules ||--o{ requirements : "erkannt durch"
  service_categories ||--o{ need_rules : "Ergebnis"
  service_categories ||--o{ service_categories : "Unterkategorie"

  providers ||--o{ provider_services : ""
  service_categories ||--o{ provider_services : ""
  providers ||--o{ provider_regions : ""
  providers ||--o{ provider_qualifications : ""
  data_sources ||--o{ providers : "Herkunft"

  requirements ||--o{ matches : "Vorschläge"
  providers ||--o{ matches : ""
  matches ||--o| inquiries : "wird zu Anfrage"
  inquiries ||--o{ inquiry_messages : ""
  inquiries ||--o{ files : "zeitlich begrenzte Freigabe"
  projects ||--o{ files : ""

  projects ||--o{ data_exports : ""
  projects ||--o{ deletion_requests : ""
  users ||--o{ audit_log : "Akteur"
```

## 3. Übersicht sämtlicher Datenobjekte

Spalte **Klasse** = Datenkategorie gemäß Brief 5.2: **P** Plattformdaten · **K** Kundendaten · **A** externe Anbieterdaten/Selbstpflege · **E** Daten externer Partner · **Ö** öffentlich zugänglich.

### A. Benutzer & Unternehmen

| Tabelle | Wichtige Felder | Klasse |
|---|---|---|
| `users` | id, email (unique), name, locale, email_verified, is_platform_admin, last_login_at, deleted_at | K |
| `auth_*` (sessions, accounts, verifications) | von der Auth-Bibliothek verwaltet, gleiche DB | K |
| `companies` | id, kind (`production`/`provider`/`partner`), name, legal_name, country, vat_id (optional), website, status | K |
| `company_memberships` | company_id, user_id, role (`owner`/`admin`/`member`), invited_by, accepted_at | K |
| `plans` | id, key (`free`/`premium`/`business`), price_cents, features jsonb | P |
| `company_subscriptions` | company_id, plan_id, status, period_start, period_end, external_billing_ref | K |

### B./C. Projekte & Phasen

| Tabelle | Wichtige Felder | Klasse |
|---|---|---|
| `projects` | id, company_id, title, project_type (`feature`/`documentary`/`series`/`short`/`commercial`/…), genre, current_phase_id, status (`active`/`on_hold`/`completed`/`deletion_pending`), planned_start, planned_end, budget_band (`<100k`/`100k–500k`/`500k–1M`/`1M–5M`/`>5M`), completed_at | K |
| `project_countries` | project_id, country_code, role (`primary`/`coproduction`/`shooting`) | K |
| `project_locations` | project_id, country_code, region, city, description | K |
| `project_members` | project_id, user_id, project_role (`lead`/`editor`/`viewer`), can_view_financials | K |
| `project_financials` (1:1, vertraulich) | project_id, budget_total_cents, currency, financing_status (`open`/`partial`/`secured`), funding_summary (verschlüsselt), budget_overview jsonb (verschlüsselt, nur Hauptpositionen) | K – sensibel |
| `production_phases` | id, key (`development`/`financing`/`pre_production`/`production`/`post_production`/`distribution`), sort_order, name_de, name_en | P |
| `project_phase_history` | project_id, phase_id, entered_at, left_at, entered_by | K |

> `budget_band` (grobe Spanne) steht im Projekt und genügt für die Bedarfserkennung. Das exakte Budget liegt
> getrennt in `project_financials` – so kann Matching ohne Zugriff auf Finanzdaten laufen (Datensparsamkeit).

### E. Aufgaben & Anforderungen

| Tabelle | Wichtige Felder | Klasse |
|---|---|---|
| `requirements` | id, project_id, phase_id, kind (`task`/`requirement`), title, description, status (`suggested`/`open`/`in_progress`/`done`/`dismissed`), due_date, service_category_id (nullable), origin (`manual`/`rule`/`ai`), rule_id, rule_version, assignee_user_id | K |

### F. Services & Regelwerk

| Tabelle | Wichtige Felder | Klasse |
|---|---|---|
| `service_categories` | id, key, parent_id, name_de, name_en, description, active – Startliste: Medienrecht, Versicherungen, Steuerberatung, Förderungen, Finanzierung, Locations, Equipment, Genehmigungen, Produktionsdienstleistungen, Postproduktion, Distribution | P |
| `need_rules` | id, key, name, conditions jsonb, service_category_id, phase_id, priority, rationale_de/en, version, active, updated_by | P |

### G. Anbieter & Datenquellen

| Tabelle | Wichtige Felder | Klasse |
|---|---|---|
| `data_sources` | id, name, kind (`self_service`/`curated`/`partner_api`/`public_register`), origin_description, usage_rights, license_url, interface_type (`manual`/`rest`/`csv_feed`/…), sync_interval, last_sync_at, availability_status | P |
| `providers` | id, company_id (nullable, gesetzt bei Selbstpflege), display_name, description, website, contact_email, contact_phone, contact_form_url, verification_status (`unverified`/`pending`/`verified`/`suspended`), verified_at, managed_by (`self`/`admin`/`external`), data_source_id, source_reference, source_updated_at, is_partner, active | A / E / Ö |
| `provider_services` | provider_id, service_category_id, specialization_note, project_types text[] | A |
| `provider_regions` | provider_id, country_code, region (nullable = ganzes Land), remote_possible | A |
| `provider_qualifications` | provider_id, title, issuer, valid_until, evidence_url | A |

### H. Matching & Vermittlung

| Tabelle | Wichtige Felder | Klasse |
|---|---|---|
| `matches` | id, project_id, requirement_id, service_category_id, provider_id, score, reasons jsonb, status (`suggested`/`shortlisted`/`dismissed`/`contacted`), engine_version | K |
| `inquiries` | id, match_id, project_id, provider_id, sender_user_id, shared_fields text[], shared_snapshot jsonb, message, status (`draft`/`sent`/`viewed`/`accepted`/`declined`/`in_contact`/`closed`), outcome (`won`/`lost`/`no_response`), sent_at, responded_at, closed_at, commission_eligible, customer_feedback | K + A |
| `inquiry_messages` | id, inquiry_id, author_user_id, body, created_at | K + A |
| `files` | id, project_id, inquiry_id (nullable), storage_key, filename, mime_type, size_bytes, sha256, uploaded_by, expires_at, deleted_at | K |

### I. Datenexport, Löschung, Protokoll

| Tabelle | Wichtige Felder | Klasse |
|---|---|---|
| `data_exports` | id, project_id, requested_by, formats text[] (`json`,`csv`), status (`queued`/`running`/`ready`/`downloaded`/`expired`/`failed`), storage_key, sha256, completeness_report jsonb (Zählungen je Tabelle + Dateien), created_at, completed_at, downloaded_at, expires_at | K |
| `deletion_requests` | id, project_id (ohne FK-Kaskade, bleibt als Nachweis), requested_by, scope (`project`/`company`/`user`), status (`requested`/`grace_period`/`executing`/`completed`/`blocked_retention`), scheduled_for, executed_at, backup_purge_after, evidence jsonb (gelöschte Datensatzzahlen, keine Inhalte) | P (Nachweis) |
| `audit_log` | id, occurred_at, actor_user_id, company_id, action, entity_type, entity_id, ip_hash, user_agent_hash, metadata jsonb (ohne Inhaltsdaten) | P |

## 4. Beschreibung der Beziehungen

1. **Benutzer ↔ Unternehmen (n:m)** über `company_memberships`. Ein Benutzer kann z. B. einer Produktionsfirma
   *und* einem Dienstleister angehören; die aktive Firma wird in der Session gewählt.
2. **Unternehmen → Projekte (1:n).** Jedes Projekt gehört genau einer Produktionsfirma = Mandant.
   Koproduktionspartner werden als `project_members` (Benutzer anderer Firmen, eingeladen) abgebildet, nicht durch Mitbesitz.
3. **Projekt ↔ Benutzer (n:m)** über `project_members` mit Projektrolle und dem separaten Recht `can_view_financials`.
4. **Projekt → Finanzen (1:1)** in eigener Tabelle mit eigener RLS-Policy – Trennung erzwingt, dass Finanzdaten nie „aus Versehen“ mitgeladen werden.
5. **Projekt → Phase:** `current_phase_id` für den Ist-Stand, `project_phase_history` für den Verlauf.
6. **Projekt → Anforderungen (1:n);** jede Anforderung optional → Servicekategorie und (bei Erkennung) → Regel inkl. Version.
7. **Servicekategorie ↔ Anbieter (n:m)** über `provider_services`; Regionen und Qualifikationen 1:n am Anbieter.
8. **Anbieter → Unternehmen (optional 1:1):** Selbstpflegende Anbieter haben ein Firmenkonto; kuratierte/externe Einträge existieren ohne Konto und können später „übernommen“ (claimed) werden.
9. **Anbieter → Datenquelle (n:1):** jeder Anbieter-Datensatz weiß, woher er stammt und wann er zuletzt aktualisiert wurde.
10. **Anforderung → Matches (1:n) → Anfrage (0..1).** Ein Match ist ein Vorschlag; erst die Anfrage überträgt (Snapshot-)Daten an den Anbieter.
11. **Anfrage → Nachrichten / Dateien (1:n).** Dateien hängen an der Anfrage mit `expires_at` – zeitlich begrenzte Freigabe.
12. **Projekt → Exporte / Löschanträge (1:n).** Löschanträge überleben die Projektlöschung bewusst als inhaltsfreier Nachweis.

**Löschkaskaden:** Alle K-Tabellen hängen per `ON DELETE CASCADE` am Projekt bzw. an der Firma. Ausnahmen:
`deletion_requests`, `audit_log` (nur IDs, keine Inhalte) und – falls rechtlich nötig – Abrechnungsbelege
(außerhalb des Projektbereichs, siehe 04).

## Redundanzvermeidung

- Keine Kopie von Anbieterdaten im Projekt – nur Referenzen (`provider_id`).
- Einzige bewusste Redundanz: `inquiries.shared_snapshot` – fachlich nötig als Beleg, *was* an wen übermittelt wurde.
- Dateien liegen nur im Objektspeicher; in Postgres nur Metadaten.
