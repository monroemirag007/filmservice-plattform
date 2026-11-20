import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrate, loadMigrations } from "../src/infra/db/migrator";
import { createTestDb, type TestDb } from "./helpers/db";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(() => t.close());

describe("Migrationen", () => {
  it("wendet alle Migrationen an und protokolliert sie", async () => {
    const files = await loadMigrations();
    const rows = await t.db.query<{ version: string }>("select version from schema_migrations order by version");
    expect(rows.map((r) => r.version)).toEqual(files.map((f) => f.version));
  });

  it("ist idempotent", async () => {
    expect(await migrate(t.db)).toEqual([]);
  });

  it("erkennt nachträglich veränderte Migrationen", async () => {
    await t.db.query("update schema_migrations set checksum = 'manipuliert' where version = '0001'");
    await expect(migrate(t.db)).rejects.toThrow(/verändert/);
    const [first] = await loadMigrations();
    await t.db.query("update schema_migrations set checksum = $1 where version = '0001'", [first!.checksum]);
  });

  it("legt alle Datenbereiche aus dem Konzept an", async () => {
    const expected = [
      "users", "companies", "company_memberships", "projects", "production_phases", "requirements",
      "service_categories", "need_rules", "providers", "data_sources", "matches", "inquiries",
      "data_exports", "deletion_requests", "audit_log", "files", "project_financials",
    ];
    const rows = await t.db.query<{ table_name: string }>(
      "select table_name from information_schema.tables where table_schema = 'public'",
    );
    const names = rows.map((r) => r.table_name);
    for (const table of expected) expect(names).toContain(table);
  });

  it("lädt die Referenzdaten", async () => {
    const [phases] = await t.db.query<{ n: number }>("select count(*)::int as n from production_phases");
    const [plans] = await t.db.query<{ n: number }>("select count(*)::int as n from plans");
    const [cats] = await t.db.query<{ n: number }>("select count(*)::int as n from service_categories");
    expect(phases!.n).toBe(6);
    expect(plans!.n).toBe(3);
    expect(cats!.n).toBeGreaterThanOrEqual(12);
  });

  it("aktiviert RLS auf allen Mandantentabellen", async () => {
    const rows = await t.db.query<{ relname: string }>(`
      select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`);
    const withoutRls = rows.map((r) => r.relname).sort();
    // Bewusst ohne RLS: Auth-Tabellen (nur serverseitig) und die Migrationstabelle
    expect(withoutRls).toEqual(
      ["accounts", "rate_limits", "schema_migrations", "sessions", "two_factors", "users", "verifications"].sort(),
    );
  });
});
