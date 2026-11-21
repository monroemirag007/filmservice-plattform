import { readFile } from "node:fs/promises";
import path from "node:path";
import type { SqlExecutor } from "@/infra/db/executor";
import { ruleFileSchema, ruleFingerprint, type RuleDefinition } from "./rules";

export const RULE_FILE = path.resolve(import.meta.dirname, "../../../db/rules/need-rules.json");

export async function loadRuleFile(file = RULE_FILE): Promise<RuleDefinition[]> {
  return ruleFileSchema.parse(JSON.parse(await readFile(file, "utf8"))).rules;
}

export type SyncReport = { created: string[]; updated: string[]; deactivated: string[]; unchanged: number };

/**
 * Spielt das Regelwerk ein (idempotent):
 * - neue Regeln → Version 1
 * - inhaltlich geänderte Regeln → Version + 1 (bereits übernommene Anforderungen behalten ihre alte Version)
 * - Regeln, die aus der Datei verschwunden sind → deaktiviert, nicht gelöscht (Nachvollziehbarkeit)
 * Läuft mit der Eigentümer-Rolle (Admin-Daten), nicht im Benutzerkontext.
 */
export async function syncRules(db: SqlExecutor, rules: RuleDefinition[]): Promise<SyncReport> {
  const report: SyncReport = { created: [], updated: [], deactivated: [], unchanged: 0 };
  await db.transaction(async (tx) => {
    const cats = new Map(
      (await tx.query<{ id: string; key: string }>("select id, key from service_categories")).map((c) => [c.key, c.id]),
    );
    const phases = new Map(
      (await tx.query<{ id: string; key: string }>("select id, key from production_phases")).map((p) => [p.key, p.id]),
    );
    const existing = new Map(
      (
        await tx.query<{
          id: string; key: string; name: string; category: string; priority: number;
          conditions: RuleDefinition["conditions"]; rationale_de: string; version: number; active: boolean;
        }>(
          `select r.id, r.key, r.name, c.key as category, r.priority, r.conditions, r.rationale_de, r.version, r.active
           from need_rules r join service_categories c on c.id = r.service_category_id`,
        )
      ).map((r) => [r.key, r]),
    );

    for (const r of rules) {
      const categoryId = cats.get(r.category);
      if (!categoryId) throw new Error(`Regel ${r.key}: unbekannte Servicekategorie "${r.category}"`);
      const phaseId = r.conditions.phase_in?.[0] ? phases.get(r.conditions.phase_in[0]) ?? null : null;
      const old = existing.get(r.key);
      if (!old) {
        await tx.query(
          `insert into need_rules (key, name, conditions, service_category_id, phase_id, priority, rationale_de, version, active)
           values ($1, $2, $3::text::jsonb, $4, $5, $6, $7, 1, true)`,
          [r.key, r.name, JSON.stringify(r.conditions), categoryId, phaseId, r.priority, r.rationale],
        );
        report.created.push(r.key);
        continue;
      }
      const changed =
        ruleFingerprint({ name: old.name, category: old.category, priority: old.priority, conditions: old.conditions, rationale: old.rationale_de }) !==
        ruleFingerprint(r);
      if (changed || !old.active) {
        await tx.query(
          `update need_rules set name = $2, conditions = $3::text::jsonb, service_category_id = $4, phase_id = $5,
             priority = $6, rationale_de = $7, active = true, version = version + $8 where id = $1`,
          [old.id, r.name, JSON.stringify(r.conditions), categoryId, phaseId, r.priority, r.rationale, changed ? 1 : 0],
        );
        report.updated.push(r.key);
      } else {
        report.unchanged++;
      }
    }

    const keys = new Set(rules.map((r) => r.key));
    for (const old of existing.values()) {
      if (!keys.has(old.key) && old.active) {
        await tx.query("update need_rules set active = false where id = $1", [old.id]);
        report.deactivated.push(old.key);
      }
    }
  });
  return report;
}
