import "server-only";
import { sql } from "drizzle-orm";
import { db } from "./client";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type RequestContext = { userId: string };

/**
 * Führt fachliche Datenbankzugriffe im Kontext eines Benutzers aus.
 *
 * - `set local role app_rw`: auch wenn die Verbindung privilegiert wäre (z. B. lokal als postgres),
 *   gelten innerhalb der Transaktion die RLS-Policies.
 * - `app.user_id`: wird von allen Policies über app.current_user_id() gelesen.
 * Beides gilt nur bis zum Ende der Transaktion und kann nicht in andere Requests "lecken".
 */
export async function withRequestContext<T>(ctx: RequestContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`set local role app_rw`);
    await tx.execute(sql`select set_config('app.user_id', ${ctx.userId}, true)`);
    return fn(tx);
  });
}
