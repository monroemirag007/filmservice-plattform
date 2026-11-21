import { sql } from "drizzle-orm";
import type { Tx } from "@/infra/db/context";

/** Audit-Eintrag im Kontext des angemeldeten Benutzers (nur Metadaten, keine Inhalte). */
export async function writeAudit(
  tx: Tx,
  action: string,
  companyId: string | null,
  entityType: string | null,
  entityId: string | null,
  metadata: Record<string, unknown> = {},
) {
  await tx.execute(
    sql`select app.write_audit(${action}, ${companyId}::uuid, ${entityType}, ${entityId}::uuid, ${JSON.stringify(metadata)}::jsonb)`,
  );
}
