# Filmservice-Plattform

Projektorientierte Service- und Vermittlungsinfrastruktur für Filmproduktionen:
`FILMPROJEKT → PRODUKTIONSPHASE → BEDARF → SERVICE → ANBIETER → VERMITTLUNG`.

Konzept (Phase 1, freigegeben am 18.11.2026): [docs/README.md](docs/README.md)

## Stand: Phase 2 – Datenbank & Authentifizierung

| Bereich | Umsetzung |
|---|---|
| Datenbank | Vollständiges Schema aller Datenbereiche A–I als versionierte SQL-Migrationen in [`db/migrations`](db/migrations) |
| Mandantentrennung | Row Level Security auf allen Fachtabellen, portabel über `current_setting('app.user_id')` ([0002_access_control.sql](db/migrations/0002_access_control.sql)) |
| Zugriff | Zentral über [`withRequestContext`](src/infra/db/context.ts); Drizzle ORM, keine Supabase-Client-Bibliothek |
| Auth | Better Auth in eigener DB: Registrierung, E-Mail-Bestätigung, Login, Passwort-Reset, TOTP-2FA (Pflicht für Inhaber), Argon2id, Rate-Limiting |
| Unternehmen | Firma anlegen (Produktion/Dienstleister), Team einladen, Rollen ändern, Mitglieder entfernen, Firmenwechsel |
| Audit | Login, Registrierung, Firmen- und Teamänderungen über `app.write_audit()`; IP/User-Agent nur gehasht |
| Tests | Migrationen, Schema-Abgleich, Rollenregeln und 25+ RLS-Szenarien – lokal mit PGlite, in CI zusätzlich gegen Standard-PostgreSQL 16 |

Getroffene Entscheidungen (E1–E5): Better Auth · Hetzner + Coolify · Hetzner Object Storage · DE + EN vorbereitet · Budget-Spanne im Projekt, exakter Betrag optional im Finanzbereich.

## Lokal starten

Voraussetzungen: Node.js ≥ 22, Docker Desktop.

```bash
npm install
```

```bash
docker compose up -d
```

```bash
copy .env.example .env.local
```

In `.env.local` `BETTER_AUTH_SECRET` und `APP_ENCRYPTION_KEY` setzen (je 32 zufällige Bytes, base64). Dann:

```bash
npm run db:migrate
```

```bash
npm run db:create-login-role
```

(mit `APP_LOGIN_PASSWORD=app_login_dev` und `MIGRATION_DATABASE_URL` aus `.env.local`)

```bash
npm run dev
```

App: http://localhost:3000 · E-Mails: in der Konsole oder mit `MAIL_TRANSPORT=smtp://localhost:1025` unter http://localhost:8025.

## Tests

```bash
npm test
```

Läuft ohne Docker gegen PGlite (PostgreSQL als WebAssembly). Gegen einen echten Server: `TEST_DATABASE_URL` setzen. **Achtung:** Die Testdatenbank wird dabei vollständig geleert.

## Datenbankrollen

| Rolle | Zweck |
|---|---|
| Eigentümer (lokal `postgres`) | Führt Migrationen aus, besitzt alle Tabellen. Nur in `MIGRATION_DATABASE_URL`. |
| `app_rw` (NOLOGIN) | Rechte der Anwendung, unterliegt RLS. |
| `app_login` | Login-Rolle der App (`DATABASE_URL`), Mitglied von `app_rw`, besitzt nichts → RLS greift immer. |

Auth-Tabellen (`users`, `sessions`, `accounts`, `verifications`, `two_factors`, `rate_limits`) haben bewusst keine RLS: Sie werden nur serverseitig von Better Auth genutzt.

## Regeln für die Weiterentwicklung

1. Schemaänderungen nur als **neue** Datei in `db/migrations` – angewendete Migrationen sind per Prüfsumme gesperrt.
2. Fachliche Abfragen nur innerhalb von `withRequestContext`.
3. Keine Supabase-spezifischen Funktionen (`auth.uid()`, Storage-Policies, Edge Functions).
4. Infrastruktur nur über Umgebungsvariablen.
