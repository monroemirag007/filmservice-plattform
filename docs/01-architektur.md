# 1. Technisches Architekturkonzept

## 1.1 Anforderungsanalyse – die prägenden Treiber

| Treiber | Konsequenz für die Architektur |
|---|---|
| Kostengünstig starten | Ein einziges Deployment (modularer Monolith), verwaltete Postgres-Instanz, keine Microservices |
| Später selbst hosten | Nur Standard-PostgreSQL, eigene Datenzugriffsschicht, S3-kompatibler Dateispeicher, alles über Umgebungsvariablen, Container-fähig |
| Datenhoheit beim Kunden | Datensparsamkeit, Projekt-Lebenszyklus mit Export + Löschung, explizite Freigabe pro Vermittlungsanfrage |
| Vermittlung statt Jobbörse | Kernlogik = Regelwerk (Phase → Bedarf → Service) + Matching (Service → Anbieter), nicht Profilsuche |
| Klein starten, wachsen | Anbieter können kuratiert, selbst gepflegt oder aus externen Quellen stammen – mit Herkunftsnachweis |
| Später KI | Bedarfserkennung hinter einer Schnittstelle (`NeedDetector`), regelbasierte Implementierung zuerst |

## 1.2 Empfohlener Tech-Stack

| Schicht | Empfehlung | Begründung / Portabilität |
|---|---|---|
| Sprache | TypeScript (durchgängig) | Ein Stack für UI, API, Regeln, Export |
| Web-App | **Next.js (App Router)**, Server Actions + Route Handlers | SaaS-UI und API in einem Deployment; als Node-Container überall lauffähig |
| UI | Tailwind CSS + shadcn/ui (Radix) | Hochwertige, ruhige SaaS-Anmutung; Komponenten liegen im eigenen Repo |
| Datenbank | **PostgreSQL 16** – Start: Supabase (EU/Frankfurt) | Standard-Postgres; Supabase nur als *Hoster*, nicht als Framework |
| DB-Zugriff | **Drizzle ORM** über direkte Postgres-Verbindung (`DATABASE_URL`) | Typsicher, erzeugt reine SQL-Migrationen, kein Supabase-Client in der Geschäftslogik |
| Migrationen | Versionierte `.sql`-Dateien in `db/migrations/` (Git) | Mit jedem Postgres reproduzierbar |
| Authentifizierung | **Better Auth** (Sessions/Users in eigener Postgres-DB) – *offene Entscheidung, siehe 06* | Keine Kopplung an `auth.uid()`/GoTrue; Migration ohne Passwort-Resets |
| Dateispeicher | S3-kompatible Schnittstelle (`FileStorage`-Adapter) – Start: Supabase Storage (S3-API) oder Hetzner Object Storage | Später MinIO / eigener S3 ohne Codeänderung |
| Hintergrundjobs | Postgres-basierte Queue (**pg-boss**) | Keine zusätzliche Infrastruktur (kein Redis); Export, Löschung, Sync-Jobs |
| E-Mail | SMTP-Adapter (Start z. B. Postmark/Brevo EU) | Austauschbar per Umgebungsvariable |
| Hosting App | Docker-Image; Start auf Vercel (EU-Region) *oder* Hetzner + Coolify – *offen* | Container = Umzug ohne Umbau |
| Monitoring | Sentry (EU) oder selbst gehostetes GlitchTip, strukturierte Logs | Keine personenbezogenen Inhalte in Logs |
| Tests | Vitest (Unit, Regeln), Playwright (E2E), Testcontainers-Postgres (RLS/Migrationen) | Tests laufen gegen echtes Postgres, nicht gegen Supabase |

## 1.3 Systemübersicht

```mermaid
flowchart LR
  subgraph Client
    B[Browser]
  end
  subgraph App["Next.js App (Docker-Container)"]
    UI[UI / Server Components]
    API[Server Actions & API]
    subgraph Domain["Domänenmodule"]
      P[projects]
      N[needs – Regelwerk]
      S[services & providers]
      M[matching & inquiries]
      D[privacy – Export/Löschung]
      A[accounts & tenants]
    end
    subgraph Ports["Adapter / Ports"]
      DB[(db – Drizzle)]
      FS[FileStorage]
      MAIL[Mailer]
      EXT[ExternalSource-Adapter]
      Q[Job-Queue pg-boss]
    end
  end
  PG[(PostgreSQL\nSupabase → eigener Server)]
  S3[(S3-kompatibler\nObjektspeicher)]
  X[Externe Datenquellen\nPartner-APIs, Register]
  B --> UI --> API --> Domain --> Ports
  DB --> PG
  Q --> PG
  FS --> S3
  EXT -. optional, fehlertolerant .-> X
```

**Prinzip „Ports & Adapter“:** Domänenmodule kennen nur Schnittstellen (`ProjectRepository`, `FileStorage`,
`Mailer`, `ExternalProviderSource`, `NeedDetector`). Infrastruktur steckt ausschließlich in Adaptern, die über
Umgebungsvariablen gewählt werden. Damit ist „Supabase → eigener Server“ ein Konfigurationswechsel.

## 1.4 Repository-Struktur (geplant)

```
/app                 Next.js-Routen (UI)
/src/domain/<modul>  Geschäftslogik je Modul (rein TypeScript, testbar ohne DB)
/src/infra/db        Drizzle-Schema, Repositories, Transaktions-/RLS-Kontext
/src/infra/storage   FileStorage: s3-adapter.ts, local-adapter.ts (Dev)
/src/infra/sources   ExternalProviderSource-Adapter je Datenquelle
/src/infra/jobs      pg-boss Worker: export, deletion, source-sync, file-expiry
/db/migrations       Versionierte SQL-Migrationen
/db/seed             Phasen, Servicekategorien, Startregeln, Demo-Daten
/docs                Diese Dokumentation + Datenbankdoku + Runbooks
/docker              Dockerfile, docker-compose (App + Postgres + MinIO) für lokal & Self-Hosting
```

`docker-compose up` startet von Tag 1 an die **komplette Selbsthosting-Variante lokal** – damit ist die spätere
Migration ständig getestet.

## 1.5 Kernlogik A – Bedarfserkennung (regelbasiert)

Schnittstelle:

```ts
interface NeedDetector {
  detect(project: ProjectFacts): DetectedNeed[];   // deterministisch, erklärbar
}
type DetectedNeed = { serviceCategory: string; phase: PhaseKey; priority: 1|2|3;
                      ruleId: string; rationale: string };
```

Regeln liegen in der Tabelle `need_rules` und sind im Admin-Bereich pflegbar. Jede Regel hat:

- **Bedingungen** (JSON, validiert per Schema): `phase_in`, `project_type_in`, `country_count_gte`,
  `countries_any`, `budget_band_gte/lte`, `financing_status_in`, `has_locations`, `genre_in`
- **Ergebnis**: Servicekategorie, Priorität, Begründungstext (wird dem Nutzer angezeigt)
- **Version / aktiv-Flag**: Änderungen sind nachvollziehbar; erkannte Bedarfe speichern die `rule_id` + Version.

Beispiel aus dem Brief (Independent-Spielfilm, DE + ES, 800.000 €, Pre-Production):

| Regel | Bedingung | Ergebnis |
|---|---|---|
| R-INT-TAX | `country_count_gte: 2` | Internationale Steuerberatung |
| R-COPROD-LAW | `country_count_gte: 2`, `phase_in: [financing, pre_production]` | Medienrecht (Koproduktionsvertrag) |
| R-INS-PRE | `phase_in: [pre_production]` | Filmversicherung |
| R-LOC | `phase_in: [pre_production]`, `has_locations` | Location Management, Drehgenehmigungen |
| R-COORD | `project_type_in: [feature]`, `budget_band_gte: 500k` | Produktionskoordination |

Erkannte Bedarfe werden als **Vorschläge** angezeigt; erst wenn der Nutzer sie übernimmt, entsteht eine
`requirement`. Erledigte Schritte (`status = done`) unterdrücken erneute Vorschläge.
**KI-Erweiterung später:** zweite Implementierung `LlmNeedDetector`, deren Vorschläge als zusätzliche Quelle
(`origin = 'ai'`) gekennzeichnet werden – das Regelwerk bleibt die nachvollziehbare Basis.

## 1.6 Kernlogik B – Matching & Vermittlung

1. **Kandidaten:** Anbieter mit passender Servicekategorie, aktiv, nicht gesperrt.
2. **Score (transparent, 0–100):** Region/Land-Abdeckung (40) · Verifizierungsstatus (25) ·
   Spezialisierung auf Projektart/Genre (15) · Aktualität des Profils (10) · Partnerstatus (10, offen ausgewiesen).
3. **Begründung** wird als strukturierte Liste gespeichert (`reasons`) und im UI angezeigt („deckt Spanien ab“, „verifiziert“).
4. **Vermittlungsanfrage:** Nutzer wählt explizit, welche Felder geteilt werden (Checkboxen, Budget standardmäßig **aus**).
   Gespeichert wird ein **Snapshot** genau der freigegebenen Daten – der Anbieter sieht nie das Projekt selbst.
5. **Status-Workflow:** `draft → sent → viewed → accepted | declined → in_contact → closed (won/lost/no_response)`.
6. **Rückmeldung** des Kunden nach Abschluss (Bewertung intern, Basis für Provisionen und Qualitätssignal).

Wenn eine externe Quelle ausfällt, arbeitet das Matching mit dem zuletzt gültigen Stand weiter; Profile zeigen
„zuletzt aktualisiert am … · Quelle …“.

## 1.7 Externe Datenquellen

```ts
interface ExternalProviderSource {
  id: string;                         // verweist auf data_sources.id
  fetchUpdates(since?: Date): Promise<ExternalProviderRecord[]>;
  healthCheck(): Promise<'ok'|'degraded'|'down'>;
}
```

- Jede Quelle ist in `data_sources` dokumentiert: Herkunft, Nutzungsrechte/Lizenz, Schnittstellenart, Sync-Intervall, letzter Sync, Status.
- Sync läuft als Hintergrundjob; Fehler setzen nur den Quellenstatus, nie die App außer Betrieb.
- **Kein Scraping.** Zulässig: Selbstpflege durch Anbieter, manuell kuratierte Einträge mit Quellenangabe, offizielle APIs/Partnerfeeds mit vertraglicher Grundlage.

## 1.8 Geschäftsmodell – technische Vorbereitung

Im MVP nur das Datenmodell, keine Zahlungsabwicklung:
`plans` (free, premium 29,90 €, business), `company_subscriptions`, Feature-Flags je Plan
(`max_active_projects`, `advanced_management`), sowie an `inquiries` die Felder für Provisionstracking
(`outcome`, `commission_eligible`). Abrechnung (z. B. Stripe) folgt nach dem MVP über einen `Billing`-Adapter.

## 1.9 Oberflächenstruktur

Navigation: **Dashboard · Meine Projekte · Services · Anbieter · Vermittlungen · Unternehmen · Einstellungen · Daten & Datenschutz**.
Projektansicht mit Tabs: Übersicht · Phasen · Anforderungen · Passende Anbieter · Anfragen · Finanzen (nur berechtigt) · Abschluss & Export.

Das Dashboard zeigt je aktivem Projekt: aktuelle Phase (Phasenleiste), Status, offene Aufgaben mit Fristen,
„Nächste Schritte“ (Top-3 erkannte Bedarfe), laufende Vermittlungen mit Status.
Designsprache: dunkles, ruhiges „Produktionsinfrastruktur“-Look (Kontrollraum statt Marktplatz), keine Profilkacheln mit Fotos im Vordergrund.

Anbieter-Ansicht (eigener Bereich): Eingegangene Anfragen, eigenes Profil, Servicegebiete, Qualifikationen.
