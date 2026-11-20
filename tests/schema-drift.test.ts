import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import * as schema from "../src/infra/db/schema";
import { createTestDb, type TestDb } from "./helpers/db";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(() => t.close());

describe("Drizzle-Schema ↔ SQL-Migrationen", () => {
  const tables = Object.values(schema as Record<string, unknown>).filter((v): v is PgTable => v instanceof PgTable);

  it.each(tables.map((tbl) => [getTableConfig(tbl).name, tbl] as const))("%s: alle Spalten existieren", async (name, tbl) => {
    const rows = await t.db.query<{ column_name: string }>(
      "select column_name from information_schema.columns where table_schema = 'public' and table_name = $1",
      [name],
    );
    const dbColumns = new Set(rows.map((r) => r.column_name));
    expect(dbColumns.size, `Tabelle ${name} fehlt in der Datenbank`).toBeGreaterThan(0);
    for (const col of getTableConfig(tbl).columns) {
      expect(dbColumns.has(col.name), `Spalte ${name}.${col.name} fehlt`).toBe(true);
    }
  });
});
