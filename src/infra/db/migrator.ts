import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { SqlExecutor } from "./executor";

export const MIGRATIONS_DIR = path.resolve(import.meta.dirname, "../../../db/migrations");

export type MigrationFile = { version: string; filename: string; sql: string; checksum: string };

export async function loadMigrations(dir = MIGRATIONS_DIR): Promise<MigrationFile[]> {
  const names = (await readdir(dir)).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
  return Promise.all(
    names.map(async (filename) => {
      // Zeilenenden normalisieren, damit Windows- und Linux-Checkouts dieselbe Prüfsumme ergeben
      const sql = (await readFile(path.join(dir, filename), "utf8")).replace(/\r\n/g, "\n");
      return {
        version: filename.slice(0, 4),
        filename,
        sql,
        checksum: createHash("sha256").update(sql).digest("hex"),
      };
    }),
  );
}

/**
 * Führt alle noch nicht angewendeten Migrationen in Reihenfolge aus, jede in eigener Transaktion.
 * Bereits angewendete Migrationen dürfen nicht nachträglich verändert werden (Prüfsummenvergleich).
 */
export async function migrate(
  db: SqlExecutor,
  opts: { dir?: string; log?: (msg: string) => void } = {},
): Promise<string[]> {
  const log = opts.log ?? (() => {});
  await db.exec(`
    create table if not exists schema_migrations (
      version    text primary key,
      filename   text not null,
      checksum   text not null,
      applied_at timestamptz not null default now()
    )`);

  const applied = new Map(
    (await db.query<{ version: string; checksum: string }>("select version, checksum from schema_migrations")).map(
      (r) => [r.version, r.checksum],
    ),
  );

  const done: string[] = [];
  for (const m of await loadMigrations(opts.dir)) {
    const existing = applied.get(m.version);
    if (existing) {
      if (existing !== m.checksum) {
        throw new Error(
          `Migration ${m.filename} wurde nach dem Anwenden verändert. Änderungen gehören in eine neue Migration.`,
        );
      }
      continue;
    }
    log(`→ ${m.filename}`);
    await db.transaction(async (tx) => {
      await tx.exec(m.sql);
      await tx.query("insert into schema_migrations (version, filename, checksum) values ($1, $2, $3)", [
        m.version,
        m.filename,
        m.checksum,
      ]);
    });
    done.push(m.filename);
  }
  return done;
}
