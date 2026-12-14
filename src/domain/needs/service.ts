import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/infra/db/context";
import { needRules, productionPhases, projectMembers, projects, requirements, serviceCategories, users } from "@/infra/db/schema";
import { writeAudit } from "@/domain/shared/audit";
import { DomainError } from "@/domain/shared/errors";
import { getProject, type ProjectDetail } from "@/domain/projects/service";
import type { PhaseKey } from "@/domain/projects/catalog";
import { conditionsSchema, detectNeeds, type ActiveRule, type DetectedNeed, type ProjectFacts } from "./rules";

type Ctx = { userId: string };

export const REQUIREMENT_STATUS = {
  open: "Offen",
  in_progress: "In Arbeit",
  done: "Erledigt",
  dismissed: "Verworfen",
} as const;
export type RequirementStatus = keyof typeof REQUIREMENT_STATUS;

export async function loadActiveRules(tx: Tx): Promise<ActiveRule[]> {
  const rows = await tx
    .select({
      id: needRules.id,
      key: needRules.key,
      name: needRules.name,
      version: needRules.version,
      priority: needRules.priority,
      conditions: needRules.conditions,
      rationale: needRules.rationaleDe,
      serviceCategoryId: serviceCategories.id,
      serviceCategoryKey: serviceCategories.key,
      serviceCategoryName: serviceCategories.nameDe,
    })
    .from(needRules)
    .innerJoin(serviceCategories, eq(serviceCategories.id, needRules.serviceCategoryId))
    .where(eq(needRules.active, true));
  // Ungültige Bedingungen (z. B. von Hand in der DB geändert) ignorieren statt die Seite zu brechen
  return rows.flatMap((r) => {
    const c = conditionsSchema.safeParse(r.conditions);
    return c.success ? [{ ...r, conditions: c.data }] : [];
  });
}

export function factsOf(p: ProjectDetail): ProjectFacts {
  return {
    phase: p.phaseKey,
    projectType: p.projectType,
    countries: p.countries.map((c) => c.code),
    budgetBand: p.budgetBand,
    hasLocations: p.locations.length > 0,
    genres: p.genres,
    distributionChannels: p.distributionChannels,
  };
}

export type RequirementRow = Awaited<ReturnType<typeof listRequirements>>[number];

export async function listRequirements(tx: Tx, projectId: string) {
  const rows = await tx
    .select({
      id: requirements.id,
      kind: requirements.kind,
      title: requirements.title,
      description: requirements.description,
      status: requirements.status,
      dueDate: requirements.dueDate,
      origin: requirements.origin,
      ruleId: requirements.ruleId,
      ruleVersion: requirements.ruleVersion,
      serviceCategoryId: requirements.serviceCategoryId,
      serviceCategoryName: serviceCategories.nameDe,
      phaseKey: productionPhases.key,
      assigneeName: users.name,
      createdAt: requirements.createdAt,
    })
    .from(requirements)
    .leftJoin(serviceCategories, eq(serviceCategories.id, requirements.serviceCategoryId))
    .leftJoin(productionPhases, eq(productionPhases.id, requirements.phaseId))
    .leftJoin(users, eq(users.id, requirements.assigneeUserId))
    .where(eq(requirements.projectId, projectId))
    .orderBy(sql`${requirements.dueDate} asc nulls last`, asc(requirements.createdAt));
  return rows.map((r) => ({ ...r, status: r.status as RequirementStatus | "suggested", phaseKey: r.phaseKey as PhaseKey | null }));
}

/** Vorschläge = erkannte Bedarfe minus alles, was zu dieser Regel oder Kategorie schon existiert (auch verworfen). */
export function openSuggestions(detected: DetectedNeed[], existing: Pick<RequirementRow, "ruleId" | "serviceCategoryId">[]) {
  const rules = new Set(existing.map((r) => r.ruleId).filter(Boolean));
  const cats = new Set(existing.map((r) => r.serviceCategoryId).filter(Boolean));
  return detected.filter((d) => !rules.has(d.ruleId) && !cats.has(d.serviceCategoryId));
}

export async function getNeeds(tx: Tx, ctx: Ctx, projectId: string) {
  const project = await getProject(tx, ctx, projectId);
  if (!project) return null;
  const [rules, reqs] = await Promise.all([loadActiveRules(tx), listRequirements(tx, projectId)]);
  return { project, requirements: reqs, suggestions: openSuggestions(detectNeeds(factsOf(project), rules), reqs) };
}

function mapDbError(err: unknown): never {
  const msg = err instanceof Error ? `${err.message} ${(err as { cause?: Error }).cause?.message ?? ""}` : "";
  if (msg.includes("row-level security") || msg.includes("permission denied")) {
    throw new DomainError("Dafür fehlt dir die Berechtigung.");
  }
  if (msg.includes("requirements_project_rule_uq") || msg.includes("duplicate key")) {
    throw new DomainError("Dieser Vorschlag wurde bereits bearbeitet.");
  }
  throw err;
}

async function phaseId(tx: Tx, key: PhaseKey | null) {
  if (!key) return null;
  const [p] = await tx.select({ id: productionPhases.id }).from(productionPhases).where(eq(productionPhases.key, key));
  return p?.id ?? null;
}

/** Vorschlag übernehmen (→ offene Anforderung) oder verwerfen. Die Regel muss aktuell tatsächlich greifen. */
export async function decideSuggestion(tx: Tx, ctx: Ctx, projectId: string, ruleId: string, decision: "accept" | "dismiss") {
  const needs = await getNeeds(tx, ctx, projectId);
  if (!needs) throw new DomainError("Projekt nicht gefunden.");
  if (!needs.project.access.canEdit) throw new DomainError("Dafür fehlt dir die Berechtigung.");
  const s = needs.suggestions.find((x) => x.ruleId === ruleId);
  if (!s) throw new DomainError("Dieser Vorschlag gilt nicht mehr – vielleicht hat sich das Projekt geändert.");
  await tx
    .insert(requirements)
    .values({
      projectId,
      phaseId: await phaseId(tx, needs.project.phaseKey),
      kind: "requirement",
      title: s.title,
      description: s.rationale,
      status: decision === "accept" ? "open" : "dismissed",
      serviceCategoryId: s.serviceCategoryId,
      origin: "rule",
      ruleId: s.ruleId,
      ruleVersion: s.ruleVersion,
    })
    .catch(mapDbError);
  await writeAudit(tx, decision === "accept" ? "need.accepted" : "need.dismissed", needs.project.companyId, "project", projectId, {
    rule: s.ruleKey,
    version: s.ruleVersion,
  });
}

export const requirementInputSchema = z.object({
  kind: z.enum(["task", "requirement"]).default("task"),
  title: z.string().trim().min(1, "Bitte einen Titel angeben").max(200),
  description: z.string().trim().max(2000).optional().transform((v) => v || null),
  dueDate: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || null)
    .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Ungültiges Datum"),
  serviceCategoryId: z.string().optional().transform((v) => v || null),
  assigneeUserId: z.string().optional().transform((v) => v || null),
});

export async function createRequirement(tx: Tx, ctx: Ctx, projectId: string, input: z.input<typeof requirementInputSchema>) {
  const data = requirementInputSchema.parse(input);
  const project = await getProject(tx, ctx, projectId);
  if (!project?.access.canEdit) throw new DomainError("Dafür fehlt dir die Berechtigung.");
  if (data.assigneeUserId) {
    const [m] = await tx
      .select({ id: projectMembers.userId })
      .from(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, data.assigneeUserId)));
    if (!m) throw new DomainError("Zuständige Person muss zum Projekt gehören.");
  }
  await tx
    .insert(requirements)
    .values({ projectId, phaseId: await phaseId(tx, project.phaseKey), origin: "manual", status: "open", ...data })
    .catch(mapDbError);
}

export async function setRequirementStatus(tx: Tx, ctx: Ctx, projectId: string, id: string, status: RequirementStatus) {
  const project = await getProject(tx, ctx, projectId);
  if (!project?.access.canEdit) throw new DomainError("Dafür fehlt dir die Berechtigung.");
  await tx
    .update(requirements)
    .set({ status })
    .where(and(eq(requirements.id, id), eq(requirements.projectId, projectId)))
    .catch(mapDbError);
}

/** Löscht eine Anforderung. Bei verworfenen Regel-Vorschlägen heißt das: Vorschlag erscheint wieder. */
export async function deleteRequirement(tx: Tx, ctx: Ctx, projectId: string, id: string) {
  const project = await getProject(tx, ctx, projectId);
  if (!project?.access.canEdit) throw new DomainError("Dafür fehlt dir die Berechtigung.");
  await tx.delete(requirements).where(and(eq(requirements.id, id), eq(requirements.projectId, projectId))).catch(mapDbError);
}

/** Für das Dashboard: offene Anforderungen und die wichtigsten Vorschläge je aktivem Projekt. */
export async function companyNeedsOverview(tx: Tx, ctx: Ctx, companyId: string) {
  const active = await tx
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.companyId, companyId), eq(projects.status, "active")));
  const ids = active.map((p) => p.id);
  const [open] = ids.length
    ? await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(requirements)
        .where(and(inArray(requirements.projectId, ids), inArray(requirements.status, ["open", "in_progress"])))
    : [{ n: 0 }];
  const rules = await loadActiveRules(tx);
  const perProject = [];
  for (const id of ids) {
    const project = await getProject(tx, ctx, id);
    if (!project) continue;
    const reqs = await listRequirements(tx, id);
    perProject.push({ project, suggestions: openSuggestions(detectNeeds(factsOf(project), rules), reqs) });
  }
  return { openCount: open?.n ?? 0, perProject };
}

/**
 * Für das Dashboard: offene Anforderungen und Aufgaben aller aktiven Projekte, die Aufmerksamkeit brauchen –
 * überfällig, bald fällig (14 Tage) oder mir zugewiesen. Sortiert nach Frist, ohne Frist zuletzt.
 */
export async function attentionItems(tx: Tx, ctx: Ctx, companyId: string, today = new Date().toISOString().slice(0, 10)) {
  const soon = new Date(`${today}T00:00:00Z`);
  soon.setUTCDate(soon.getUTCDate() + 14);
  const horizon = soon.toISOString().slice(0, 10);
  const rows = await tx
    .select({
      id: requirements.id,
      title: requirements.title,
      status: requirements.status,
      dueDate: requirements.dueDate,
      assigneeUserId: requirements.assigneeUserId,
      serviceCategoryName: serviceCategories.nameDe,
      projectId: projects.id,
      projectTitle: projects.title,
    })
    .from(requirements)
    .innerJoin(projects, eq(projects.id, requirements.projectId))
    .leftJoin(serviceCategories, eq(serviceCategories.id, requirements.serviceCategoryId))
    .where(
      and(
        eq(projects.companyId, companyId),
        eq(projects.status, "active"),
        inArray(requirements.status, ["open", "in_progress"]),
        sql`(${requirements.dueDate} <= ${horizon} or ${requirements.assigneeUserId} = ${ctx.userId})`,
      ),
    )
    .orderBy(sql`${requirements.dueDate} asc nulls last`, asc(requirements.createdAt))
    .limit(50);
  return rows.map((r) => ({
    ...r,
    overdue: r.dueDate !== null && r.dueDate < today,
    mine: r.assigneeUserId === ctx.userId,
  }));
}
