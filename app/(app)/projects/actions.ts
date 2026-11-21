"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAppContext } from "@/lib/session";
import { withRequestContext } from "@/infra/db/context";
import { DomainError } from "@/domain/shared/errors";
import { canManageMembers } from "@/domain/access/policies";
import { PHASE_KEYS } from "@/domain/projects/catalog";
import {
  addProjectMember,
  changePhase,
  createProject,
  removeProjectMember,
  saveFinancials,
  setStatus,
  updateProject,
  updateProjectMember,
} from "@/domain/projects/service";

export type FormState = { error?: string; ok?: string } | undefined;

function toMessage(err: unknown): string {
  if (err instanceof DomainError) return err.message;
  if (err instanceof z.ZodError) return err.issues[0]?.message ?? "Bitte die Eingaben prüfen.";
  if (err instanceof SyntaxError) return "Die Eingaben konnten nicht gelesen werden.";
  throw err;
}

async function ctx() {
  const c = await getAppContext();
  if (!c.activeCompany) redirect("/onboarding");
  return { user: c.user, company: c.activeCompany };
}

export async function createProjectAction(_: FormState, form: FormData): Promise<FormState> {
  const { user, company } = await ctx();
  if (!canManageMembers(company.role)) return { error: "Nur Inhaber und Administratoren legen Projekte an." };
  let id: string;
  try {
    const payload = JSON.parse(String(form.get("payload")));
    id = await withRequestContext({ userId: user.id }, (tx) =>
      createProject(tx, { userId: user.id, companyId: company.id }, payload.project, payload.financials),
    );
  } catch (err) {
    return { error: toMessage(err) };
  }
  revalidatePath("/projects");
  redirect(`/projects/${id}`);
}

export async function updateProjectAction(_: FormState, form: FormData): Promise<FormState> {
  const { user } = await ctx();
  const id = String(form.get("projectId"));
  try {
    const payload = JSON.parse(String(form.get("payload")));
    await withRequestContext({ userId: user.id }, (tx) => updateProject(tx, { userId: user.id }, id, payload.project));
  } catch (err) {
    return { error: toMessage(err) };
  }
  revalidatePath(`/projects/${id}`);
  redirect(`/projects/${id}`);
}

export async function changePhaseAction(_: FormState, form: FormData): Promise<FormState> {
  const { user } = await ctx();
  const id = String(form.get("projectId"));
  try {
    const phase = z.enum(PHASE_KEYS).parse(form.get("phase"));
    await withRequestContext({ userId: user.id }, (tx) => changePhase(tx, { userId: user.id }, id, phase));
  } catch (err) {
    return { error: toMessage(err) };
  }
  revalidatePath(`/projects/${id}`);
  return { ok: "Phase geändert." };
}

export async function setStatusAction(_: FormState, form: FormData): Promise<FormState> {
  const { user } = await ctx();
  const id = String(form.get("projectId"));
  try {
    const status = z.enum(["active", "on_hold", "completed"]).parse(form.get("status"));
    await withRequestContext({ userId: user.id }, (tx) => setStatus(tx, { userId: user.id }, id, status));
  } catch (err) {
    return { error: toMessage(err) };
  }
  revalidatePath(`/projects/${id}`);
  revalidatePath("/projects");
  return { ok: "Status geändert." };
}

const memberFromForm = (form: FormData) => ({
  userId: String(form.get("userId")),
  role: String(form.get("role")),
  canViewFinancials: form.get("canViewFinancials") === "on",
});

export async function addMemberAction(_: FormState, form: FormData): Promise<FormState> {
  const { user } = await ctx();
  const id = String(form.get("projectId"));
  try {
    await withRequestContext({ userId: user.id }, (tx) => addProjectMember(tx, { userId: user.id }, id, memberFromForm(form)));
  } catch (err) {
    return { error: toMessage(err) };
  }
  revalidatePath(`/projects/${id}/team`);
  return { ok: "Zum Projekt hinzugefügt." };
}

export async function updateMemberAction(_: FormState, form: FormData): Promise<FormState> {
  const { user } = await ctx();
  const id = String(form.get("projectId"));
  try {
    await withRequestContext({ userId: user.id }, (tx) => updateProjectMember(tx, { userId: user.id }, id, memberFromForm(form)));
  } catch (err) {
    return { error: toMessage(err) };
  }
  revalidatePath(`/projects/${id}/team`);
  return { ok: "Gespeichert." };
}

export async function removeMemberAction(_: FormState, form: FormData): Promise<FormState> {
  const { user } = await ctx();
  const id = String(form.get("projectId"));
  try {
    await withRequestContext({ userId: user.id }, (tx) =>
      removeProjectMember(tx, { userId: user.id }, id, String(form.get("userId"))),
    );
  } catch (err) {
    return { error: toMessage(err) };
  }
  revalidatePath(`/projects/${id}/team`);
  return { ok: "Aus dem Projekt entfernt." };
}

export async function saveFinancialsAction(_: FormState, form: FormData): Promise<FormState> {
  const { user } = await ctx();
  const id = String(form.get("projectId"));
  try {
    await withRequestContext({ userId: user.id }, (tx) =>
      saveFinancials(tx, { userId: user.id, projectId: id }, {
        financingStatus: String(form.get("financingStatus")) as "open",
        currency: String(form.get("currency") || "EUR"),
        budgetTotal: String(form.get("budgetTotal") ?? ""),
      }),
    );
  } catch (err) {
    return { error: toMessage(err) };
  }
  revalidatePath(`/projects/${id}/financials`);
  return { ok: "Finanzdaten gespeichert (verschlüsselt)." };
}
