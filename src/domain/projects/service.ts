import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { Tx } from "@/infra/db/context";
import {
  companyMemberships,
  productionPhases,
  projectCountries,
  projectFinancials,
  projectLocations,
  projectMembers,
  projectPhaseHistory,
  projects,
  users,
} from "@/infra/db/schema";
import { decryptField, encryptField, type Keyring } from "@/infra/crypto/fields";
import { writeAudit } from "@/domain/shared/audit";
import { DomainError } from "@/domain/shared/errors";
import type { PhaseKey } from "./catalog";
import {
  financialsInputSchema,
  memberInputSchema,
  projectInputSchema,
  type FinancialsInput,
  type ProjectData,
  type ProjectInput,
} from "./schemas";

type Ctx = { userId: string };

// ------------------------------------------------------------------ Hilfen

async function phaseIdByKey(tx: Tx, key: PhaseKey): Promise<string> {
  const [row] = await tx.select({ id: productionPhases.id }).from(productionPhases).where(eq(productionPhases.key, key));
  if (!row) throw new Error(`Phase ${key} fehlt in den Referenzdaten`);
  return row.id;
}

function mapDbError(err: unknown): never {
  const msg = err instanceof Error ? `${err.message} ${(err as { cause?: Error }).cause?.message ?? ""}` : "";
  if (msg.includes("project limit reached")) {
    const limit = /limit=(\d+)/.exec(JSON.stringify(err))?.[1];
    throw new DomainError(
      `Dein Plan erlaubt ${limit ?? "nur eine begrenzte Zahl an"} aktive${limit === "1" ? "s Projekt" : " Projekte"}. ` +
        "Schließe ein Projekt ab, pausiere es oder wechsle auf Premium.",
    );
  }
  if (msg.includes("row-level security") || msg.includes("permission denied")) {
    throw new DomainError("Dafür fehlt dir die Berechtigung.");
  }
  if (msg.includes("only members with financial access")) {
    throw new DomainError("Nur wer selbst Zugriff auf die Finanzen hat, darf ihn weitergeben.");
  }
  throw err;
}

async function writeCountriesAndLocations(tx: Tx, projectId: string, data: ProjectData) {
  await tx.delete(projectCountries).where(eq(projectCountries.projectId, projectId));
  await tx.delete(projectLocations).where(eq(projectLocations.projectId, projectId));
  await tx.insert(projectCountries).values(data.countries.map((c) => ({ projectId, countryCode: c.code, role: c.role })));
  if (data.locations.length) {
    await tx.insert(projectLocations).values(data.locations.map((l) => ({ projectId, ...l })));
  }
}

const projectColumns = (data: ProjectData) => ({
  title: data.title,
  projectType: data.projectType,
  genres: data.genres,
  description: data.description,
  plannedStart: data.plannedStart,
  plannedEnd: data.plannedEnd,
  budgetBand: data.budgetBand,
  distributionChannels: data.distributionChannels,
});

// ------------------------------------------------------------------ Anlegen & Bearbeiten

export async function createProject(
  tx: Tx,
  ctx: Ctx & { companyId: string; keyring?: Keyring },
  input: ProjectInput,
  financials?: FinancialsInput | null,
): Promise<string> {
  const data = projectInputSchema.parse(input);
  const fin = financials ? financialsInputSchema.parse(financials) : null;
  // ID in der App erzeugen: Die neue Zeile ist per RLS erst nach dem Trigger lesbar (kein RETURNING nötig).
  const id = crypto.randomUUID();
  try {
    await tx.insert(projects).values({
      id,
      companyId: ctx.companyId,
      currentPhaseId: await phaseIdByKey(tx, data.phase),
      createdBy: ctx.userId,
      ...projectColumns(data),
    });
  } catch (err) {
    mapDbError(err);
  }
  await writeCountriesAndLocations(tx, id, data);
  if (fin) await saveFinancials(tx, { ...ctx, projectId: id }, fin);
  await writeAudit(tx, "project.created", ctx.companyId, "project", id, { phase: data.phase });
  return id;
}

export async function updateProject(tx: Tx, ctx: Ctx, projectId: string, input: ProjectInput) {
  const data = projectInputSchema.parse(input);
  const updated = await tx
    .update(projects)
    .set({ ...projectColumns(data), currentPhaseId: await phaseIdByKey(tx, data.phase) })
    .where(eq(projects.id, projectId))
    .returning({ companyId: projects.companyId })
    .catch(mapDbError);
  if (!updated.length) throw new DomainError("Projekt nicht gefunden oder keine Berechtigung.");
  await writeCountriesAndLocations(tx, projectId, data);
  await writeAudit(tx, "project.updated", updated[0]!.companyId, "project", projectId);
}

// ------------------------------------------------------------------ Lesen

export type ProjectListItem = Awaited<ReturnType<typeof listProjects>>[number];

export async function listProjects(tx: Tx, companyId: string) {
  const rows = await tx
    .select({
      id: projects.id,
      title: projects.title,
      projectType: projects.projectType,
      status: projects.status,
      budgetBand: projects.budgetBand,
      plannedStart: projects.plannedStart,
      plannedEnd: projects.plannedEnd,
      phaseKey: productionPhases.key,
      updatedAt: projects.updatedAt,
    })
    .from(projects)
    .leftJoin(productionPhases, eq(productionPhases.id, projects.currentPhaseId))
    .where(eq(projects.companyId, companyId))
    .orderBy(sql`case ${projects.status} when 'active' then 0 when 'on_hold' then 1 else 2 end`, desc(projects.updatedAt));

  const ids = rows.map((r) => r.id);
  const countries = ids.length
    ? await tx.select().from(projectCountries).where(inArray(projectCountries.projectId, ids))
    : [];
  return rows.map((r) => ({
    ...r,
    phaseKey: r.phaseKey as PhaseKey | null,
    countries: countries
      .filter((c) => c.projectId === r.id)
      .sort((a, b) => (a.role === "primary" ? -1 : b.role === "primary" ? 1 : 0))
      .map((c) => ({ code: c.countryCode, role: c.role })),
  }));
}

export async function getProject(tx: Tx, ctx: Ctx, projectId: string) {
  const [p] = await tx
    .select({ project: projects, phaseKey: productionPhases.key })
    .from(projects)
    .leftJoin(productionPhases, eq(productionPhases.id, projects.currentPhaseId))
    .where(eq(projects.id, projectId));
  if (!p) return null;

  const [countries, locations, history, membership, companyRole] = await Promise.all([
    tx.select().from(projectCountries).where(eq(projectCountries.projectId, projectId)),
    tx.select().from(projectLocations).where(eq(projectLocations.projectId, projectId)).orderBy(asc(projectLocations.createdAt)),
    tx
      .select({ phaseKey: productionPhases.key, enteredAt: projectPhaseHistory.enteredAt, leftAt: projectPhaseHistory.leftAt, by: users.name })
      .from(projectPhaseHistory)
      .innerJoin(productionPhases, eq(productionPhases.id, projectPhaseHistory.phaseId))
      .leftJoin(users, eq(users.id, projectPhaseHistory.enteredBy))
      .where(eq(projectPhaseHistory.projectId, projectId))
      .orderBy(desc(projectPhaseHistory.enteredAt)),
    tx
      .select()
      .from(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, ctx.userId))),
    tx
      .select({ role: companyMemberships.role })
      .from(companyMemberships)
      .where(and(eq(companyMemberships.companyId, p.project.companyId), eq(companyMemberships.userId, ctx.userId))),
  ]);

  const myRole = membership[0]?.projectRole ?? null;
  const isCompanyAdmin = ["owner", "admin"].includes(companyRole[0]?.role ?? "");
  const project = p.project;
  return {
    ...project,
    phaseKey: p.phaseKey as PhaseKey | null,
    countries: countries.map((c) => ({ code: c.countryCode, role: c.role })),
    locations,
    history: history.map((h) => ({ ...h, phaseKey: h.phaseKey as PhaseKey })),
    access: {
      role: myRole,
      canEdit: isCompanyAdmin || myRole === "lead" || myRole === "editor",
      canManage: isCompanyAdmin || myRole === "lead",
      canViewFinancials: Boolean(membership[0]?.canViewFinancials),
    },
  };
}
export type ProjectDetail = NonNullable<Awaited<ReturnType<typeof getProject>>>;

// ------------------------------------------------------------------ Phase & Status

export async function changePhase(tx: Tx, ctx: Ctx, projectId: string, phase: PhaseKey) {
  const detail = await getProject(tx, ctx, projectId);
  if (!detail?.access.canManage) throw new DomainError("Nur die Projektleitung kann die Phase wechseln.");
  if (detail.phaseKey === phase) return;
  await tx.update(projects).set({ currentPhaseId: await phaseIdByKey(tx, phase) }).where(eq(projects.id, projectId));
  await writeAudit(tx, "project.phase_changed", detail.companyId, "project", projectId, { from: detail.phaseKey, to: phase });
}

export async function setStatus(tx: Tx, ctx: Ctx, projectId: string, status: "active" | "on_hold" | "completed") {
  const detail = await getProject(tx, ctx, projectId);
  if (!detail?.access.canManage) throw new DomainError("Nur die Projektleitung kann den Status ändern.");
  if (detail.status === "deletion_pending") throw new DomainError("Das Projekt ist zur Löschung vorgemerkt.");
  await tx
    .update(projects)
    .set({ status, completedAt: status === "completed" ? new Date() : null })
    .where(eq(projects.id, projectId))
    .catch(mapDbError);
  await writeAudit(tx, "project.status_changed", detail.companyId, "project", projectId, { from: detail.status, to: status });
}

// ------------------------------------------------------------------ Mitglieder

export async function listProjectMembers(tx: Tx, projectId: string) {
  return tx
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      role: projectMembers.projectRole,
      canViewFinancials: projectMembers.canViewFinancials,
    })
    .from(projectMembers)
    .innerJoin(users, eq(users.id, projectMembers.userId))
    .where(eq(projectMembers.projectId, projectId))
    .orderBy(asc(users.name));
}

/** Firmenmitglieder, die noch nicht im Projekt sind (Projekte bleiben in der Firma; externe Partner folgen später). */
export async function listAddableMembers(tx: Tx, companyId: string, projectId: string) {
  return tx
    .select({ userId: users.id, name: users.name, email: users.email })
    .from(companyMemberships)
    .innerJoin(users, eq(users.id, companyMemberships.userId))
    .where(
      and(
        eq(companyMemberships.companyId, companyId),
        sql`${companyMemberships.acceptedAt} is not null`,
        sql`not exists (select 1 from project_members pm where pm.project_id = ${projectId} and pm.user_id = ${users.id})`,
      ),
    )
    .orderBy(asc(users.name));
}

async function requireManage(tx: Tx, ctx: Ctx, projectId: string) {
  const detail = await getProject(tx, ctx, projectId);
  if (!detail?.access.canManage) throw new DomainError("Nur die Projektleitung kann das Team verwalten.");
  return detail;
}

async function assertLeadRemains(tx: Tx, projectId: string, changingUserId: string) {
  const leads = await tx
    .select({ userId: projectMembers.userId })
    .from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.projectRole, "lead")));
  if (leads.length === 1 && leads[0]!.userId === changingUserId) {
    throw new DomainError("Ein Projekt braucht mindestens eine Projektleitung.");
  }
}

export async function addProjectMember(tx: Tx, ctx: Ctx, projectId: string, input: unknown) {
  const m = memberInputSchema.parse(input);
  const detail = await requireManage(tx, ctx, projectId);
  const addable = await listAddableMembers(tx, detail.companyId, projectId);
  if (!addable.some((a) => a.userId === m.userId)) throw new DomainError("Diese Person ist kein Mitglied der Firma.");
  await tx
    .insert(projectMembers)
    .values({ projectId, userId: m.userId, projectRole: m.role, canViewFinancials: m.canViewFinancials })
    .catch(mapDbError);
  await writeAudit(tx, "project.member_added", detail.companyId, "user", m.userId, {
    project_id: projectId,
    role: m.role,
    financials: m.canViewFinancials,
  });
}

export async function updateProjectMember(tx: Tx, ctx: Ctx, projectId: string, input: unknown) {
  const m = memberInputSchema.parse(input);
  const detail = await requireManage(tx, ctx, projectId);
  if (m.role !== "lead") await assertLeadRemains(tx, projectId, m.userId);
  await tx
    .update(projectMembers)
    .set({ projectRole: m.role, canViewFinancials: m.canViewFinancials })
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, m.userId)))
    .catch(mapDbError);
  await writeAudit(tx, "project.member_changed", detail.companyId, "user", m.userId, {
    project_id: projectId,
    role: m.role,
    financials: m.canViewFinancials,
  });
}

export async function removeProjectMember(tx: Tx, ctx: Ctx, projectId: string, userId: string) {
  const detail = await requireManage(tx, ctx, projectId);
  await assertLeadRemains(tx, projectId, userId);
  await tx.delete(projectMembers).where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)));
  await writeAudit(tx, "project.member_removed", detail.companyId, "user", userId, { project_id: projectId });
}

// ------------------------------------------------------------------ Finanzen (nur mit Finanzrecht, verschlüsselt)

const budgetContext = (projectId: string) => `project_financials.budget_total:${projectId}`;

export type Financials = { financingStatus: "open" | "partial" | "secured"; currency: string; budgetTotal: number | null };

/** Liest die Finanzen; null = nicht vorhanden oder kein Recht (RLS). Jeder Zugriff wird protokolliert. */
export async function getFinancials(
  tx: Tx,
  ctx: Ctx & { keyring?: Keyring },
  projectId: string,
): Promise<Financials | null> {
  const [row] = await tx.select().from(projectFinancials).where(eq(projectFinancials.projectId, projectId));
  if (!row) return null;
  await writeAudit(tx, "project.financials_viewed", null, "project", projectId);
  return {
    financingStatus: row.financingStatus,
    currency: row.currency,
    budgetTotal: row.budgetTotalEnc
      ? Number(decryptField(row.budgetTotalEnc, budgetContext(projectId), ctx.keyring))
      : null,
  };
}

export async function saveFinancials(
  tx: Tx,
  ctx: Ctx & { projectId: string; keyring?: Keyring },
  input: FinancialsInput,
) {
  const f = financialsInputSchema.parse(input);
  const values = {
    projectId: ctx.projectId,
    financingStatus: f.financingStatus,
    currency: f.currency,
    budgetTotalEnc: f.budgetTotal === null ? null : encryptField(String(f.budgetTotal), budgetContext(ctx.projectId), ctx.keyring),
    updatedBy: ctx.userId,
  };
  await tx
    .insert(projectFinancials)
    .values(values)
    .onConflictDoUpdate({ target: projectFinancials.projectId, set: values })
    .catch(mapDbError);
  await writeAudit(tx, "project.financials_updated", null, "project", ctx.projectId);
}

// ------------------------------------------------------------------ Kennzahlen fürs Dashboard

export async function projectStats(tx: Tx, companyId: string) {
  const [row] = await tx
    .select({
      active: sql<number>`count(*) filter (where ${projects.status} = 'active')::int`,
      total: sql<number>`count(*)::int`,
    })
    .from(projects)
    .where(eq(projects.companyId, companyId));
  return row ?? { active: 0, total: 0 };
}
