import { and, eq, sql } from "drizzle-orm";
import type { Tx } from "@/infra/db/context";
import { companySubscriptions, plans, projects } from "@/infra/db/schema";

export type PlanKey = "free" | "premium" | "business";

/** Funktionen, die je nach Plan freigeschaltet sind. Quelle der Wahrheit ist `plans.features` in der Datenbank. */
export type PlanFeatures = {
  /** null = unbegrenzt */
  maxActiveProjects: number | null;
  advancedManagement: boolean;
};

export type CompanyPlan = {
  key: PlanKey;
  name: string;
  features: PlanFeatures;
  /** Aktive Projekte, soweit für den Benutzer sichtbar (Inhaber/Admins sehen alle). */
  activeProjects: number;
  /** true, wenn kein weiteres aktives Projekt mehr angelegt werden kann */
  atLimit: boolean;
};

export function parseFeatures(raw: Record<string, unknown> | null | undefined): PlanFeatures {
  const max = raw?.max_active_projects;
  return {
    maxActiveProjects: typeof max === "number" && Number.isFinite(max) ? max : null,
    advancedManagement: raw?.advanced_management === true,
  };
}

/**
 * Plan der Firma mit Nutzung. Fehlt ein Abo (Altbestand), gilt wie in der Datenbank-Prüfung `enforce_project_limit` der Free-Plan.
 */
export async function getCompanyPlan(tx: Tx, companyId: string): Promise<CompanyPlan> {
  const [sub] = await tx
    .select({ key: plans.key, name: plans.name, features: plans.features })
    .from(companySubscriptions)
    .innerJoin(plans, eq(plans.id, companySubscriptions.planId))
    .where(and(eq(companySubscriptions.companyId, companyId), sql`${companySubscriptions.status} in ('active', 'trialing')`));
  const [fallback] = sub ? [sub] : await tx.select({ key: plans.key, name: plans.name, features: plans.features }).from(plans).where(eq(plans.key, "free"));
  const [usage] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(projects)
    .where(and(eq(projects.companyId, companyId), eq(projects.status, "active")));
  const n = usage?.n ?? 0;
  const features = parseFeatures(fallback?.features);
  return {
    key: (fallback?.key ?? "free") as PlanKey,
    name: fallback?.name ?? "Free",
    features,
    activeProjects: n,
    atLimit: features.maxActiveProjects !== null && n >= features.maxActiveProjects,
  };
}
