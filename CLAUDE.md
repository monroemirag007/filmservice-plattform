# Cinematic Sense – Projektregeln für Claude

Projektorientierte Vermittlungsplattform für Filmproduktionen. Konzept: `docs/`, Entscheidungen: `docs/06-offene-entscheidungen.md`.

## Vorrang vor installierten Skills

Die Skills in `.agents/skills` sind Hilfen, diese Regeln gehen vor:

1. **Kein Supabase-Lock-in.** Supabase ist nur Postgres-Hoster. Nie `auth.uid()`, `auth.*`-Schema, Supabase-Client, Storage-Policies, Edge Functions oder Realtime in der Geschäftslogik. RLS-Kontext ausschließlich über `app.current_user_id()` (`current_setting('app.user_id')`).
2. **Schema nur per neuer Migration** in `db/migrations/NNNN_name.sql`; angewendete Migrationen nie ändern (Prüfsumme). Drizzle-Schema in `src/infra/db/schema.ts` spiegelt nur, `tests/schema-drift.test.ts` prüft.
3. **Fachliche DB-Zugriffe nur in `withRequestContext`** (`src/infra/db/context.ts`). IDs, deren Zeile direkt nach dem Insert per RLS gelesen werden müsste, in der App erzeugen (`crypto.randomUUID()`), kein `returning` nötig.
4. **Datensparsamkeit:** Budget/Finanzen nur in `project_financials` (eigene RLS, Finanzfelder verschlüsselt); nie automatisch an Anbieter. Anbieter sehen nur `inquiries.shared_snapshot`.
5. **Kein Lovable-Code übernehmen**, nur Gestaltung. Design-Tokens: `app/globals.css` (Nachtblau, hellgraue Schrift, Gold-Akzent, Michroma + Manrope über `next/font`).
6. Name der Plattform: **Cinematic Sense**. Sprache der Oberfläche: Deutsch (Englisch vorbereitet).

## Befehle

- Tests: `npm test` (PGlite) · gegen Docker-Postgres: `TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/filmservice_test npm test`
- `npm run typecheck` · `npm run build`
- Browser-Tests (Barrierefreiheit, WCAG 2.1 AA): Dev-Server starten, dann `npm run test:e2e`. Angemeldete Seiten nur mit `E2E_EMAIL`/`E2E_PASSWORD` eines lokalen Testkontos ohne 2FA-Pflicht (Werte nie ins Repo).
- Texte der Oberfläche: neue Texte in `src/i18n/messages/de.ts` anlegen und in `en.ts` spiegeln (Typecheck und `tests/dashboard.test.ts` prüfen Vollständigkeit).
- Lokal: `docker compose up -d` → `npm run db:migrate` → `npm run dev` (Mails: http://localhost:8025)
