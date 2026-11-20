import "server-only";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

/**
 * Einziger Ort, an dem die Datenbankverbindung entsteht.
 * Infrastruktur kommt ausschließlich aus Umgebungsvariablen → Supabase oder eigener Server
 * ist reine Konfiguration.
 */
function createClient() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL ist nicht gesetzt");
  const sql = postgres(url, {
    max: Number(process.env.DATABASE_POOL_SIZE ?? 10),
    ssl: process.env.DATABASE_SSL === "true" ? "require" : false,
    // Supabase-Pooler (Transaction-Mode) unterstützt keine Prepared Statements
    prepare: process.env.DATABASE_PREPARE !== "false",
    onnotice: () => {},
  });
  return { sql, db: drizzle(sql, { schema }) };
}

// In der Entwicklung überlebt der Pool Hot-Reloads
const globalForDb = globalThis as unknown as { __db?: ReturnType<typeof createClient> };
const client = globalForDb.__db ?? createClient();
if (process.env.NODE_ENV !== "production") globalForDb.__db = client;

/** Verbindung OHNE Mandantenkontext – nur für Auth und Systemjobs. Fachliche Abfragen laufen über withRequestContext. */
export const db = client.db;
export const rawSql = client.sql;
export type Db = typeof db;
