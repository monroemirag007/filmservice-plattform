import { PGlite, type Transaction } from "@electric-sql/pglite";
import postgres from "postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { drizzle as drizzlePgJs } from "drizzle-orm/postgres-js";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "../../src/infra/db/schema";
import { fromPostgresJs, type SqlExecutor } from "../../src/infra/db/executor";
import { migrate } from "../../src/infra/db/migrator";

type PgliteLike = Pick<PGlite | Transaction, "exec" | "query">;

function wrapPglite(pg: PgliteLike): Omit<SqlExecutor, "transaction"> {
  return {
    async exec(sql) {
      await pg.exec(sql);
    },
    async query<T>(sql: string, params: unknown[] = []) {
      return (await pg.query<T>(sql, params)).rows;
    },
  };
}

export type TestDb = {
  db: SqlExecutor;
  /** Drizzle-Instanz auf derselben Datenbank (für Tests der Auth-Konfiguration) */
  orm: PgDatabase<PgQueryResultHKT, typeof schema>;
  close: () => Promise<void>;
};

/**
 * Frische, vollständig migrierte Datenbank pro Testdatei.
 * Standard: PGlite (echtes PostgreSQL als WASM, keine Installation nötig).
 * Mit TEST_DATABASE_URL laufen dieselben Tests gegen einen echten Postgres-Server (CI: postgres:16).
 */
export async function createTestDb(): Promise<TestDb> {
  const url = process.env.TEST_DATABASE_URL;
  if (url) {
    const sql = postgres(url, { max: 1, onnotice: () => {} });
    await sql.unsafe(`
      drop schema if exists public cascade;
      drop schema if exists app cascade;
      create schema public;`);
    const db = fromPostgresJs(sql);
    await migrate(db);
    return { db, orm: drizzlePgJs(sql, { schema }), close: () => sql.end() };
  }

  const pg = new PGlite();
  const db: SqlExecutor = {
    ...wrapPglite(pg),
    transaction: (fn) => pg.transaction((tx) => fn({ ...wrapPglite(tx), transaction: () => { throw new Error("nested"); } })),
  };
  await migrate(db);
  return { db, orm: drizzlePglite(pg, { schema }), close: () => pg.close() };
}

/** Führt fn genauso aus wie die App: als Rolle app_rw mit gesetztem app.user_id. */
export async function asUser<T>(db: SqlExecutor, userId: string | null, fn: (tx: SqlExecutor) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.exec("set local role app_rw");
    if (userId) await tx.query("select set_config('app.user_id', $1, true)", [userId]);
    return fn(tx);
  });
}

export async function createUser(db: SqlExecutor, email: string, opts: { platformAdmin?: boolean } = {}): Promise<string> {
  const [row] = await db.query<{ id: string }>(
    "insert into users (email, name, email_verified, is_platform_admin) values ($1, $2, true, $3) returning id",
    [email, email.split("@")[0], opts.platformAdmin ?? false],
  );
  return row!.id;
}

export async function createCompanyAs(db: SqlExecutor, userId: string, name: string, kind = "production"): Promise<string> {
  return asUser(db, userId, async (tx) => {
    const [row] = await tx.query<{ id: string }>("select app.create_company($1, $2, 'DE') as id", [kind, name]);
    return row!.id;
  });
}
