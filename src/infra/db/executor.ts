import type { Sql } from "postgres";

/**
 * Minimale, treiberunabhängige SQL-Schnittstelle. Wird von Migrationen und Tests genutzt,
 * damit dieselbe Logik gegen postgres-js (Supabase / eigener Server) und PGlite (Tests) läuft.
 */
export interface SqlExecutor {
  /** Führt ein oder mehrere Statements ohne Parameter aus. */
  exec(sql: string): Promise<void>;
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  transaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T>;
}

type PgJsLike = Pick<Sql, "unsafe">;

function wrapPgJs(sql: PgJsLike): Omit<SqlExecutor, "transaction"> {
  return {
    async exec(text) {
      await sql.unsafe(text);
    },
    async query<T>(text: string, params: unknown[] = []) {
      // postgres-js erwartet einen spezifischen Parametertyp; unsere Werte sind einfache Skalare.
      const rows = await sql.unsafe(text, params as never[]);
      return rows as unknown as T[];
    },
  };
}

export function fromPostgresJs(sql: Sql): SqlExecutor {
  return {
    ...wrapPgJs(sql),
    async transaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> {
      const result = await sql.begin(async (tx) => {
        const inner: SqlExecutor = {
          ...wrapPgJs(tx),
          transaction: () => {
            throw new Error("Verschachtelte Transaktionen werden nicht unterstützt");
          },
        };
        return fn(inner);
      });
      return result as T;
    },
  };
}
