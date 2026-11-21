"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAppContext } from "@/lib/session";
import { withRequestContext } from "@/infra/db/context";
import { DomainError } from "@/domain/shared/errors";
import {
  createRequirement,
  decideSuggestion,
  deleteRequirement,
  setRequirementStatus,
} from "@/domain/needs/service";

type FormState = { error?: string; ok?: string } | undefined;

function toMessage(err: unknown): string {
  if (err instanceof DomainError) return err.message;
  if (err instanceof z.ZodError) return err.issues[0]?.message ?? "Bitte die Eingaben prüfen.";
  throw err;
}

function refresh(projectId: string) {
  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/projects/${projectId}/needs`);
  revalidatePath("/dashboard");
}

export async function decideSuggestionAction(_: FormState, form: FormData): Promise<FormState> {
  const { user } = await getAppContext();
  const projectId = String(form.get("projectId"));
  const decision = form.get("decision") === "dismiss" ? "dismiss" : "accept";
  try {
    await withRequestContext({ userId: user.id }, (tx) =>
      decideSuggestion(tx, { userId: user.id }, projectId, String(form.get("ruleId")), decision),
    );
  } catch (err) {
    return { error: toMessage(err) };
  }
  refresh(projectId);
  return { ok: decision === "accept" ? "Als Anforderung übernommen." : "Vorschlag ausgeblendet." };
}

export async function createRequirementAction(_: FormState, form: FormData): Promise<FormState> {
  const { user } = await getAppContext();
  const projectId = String(form.get("projectId"));
  try {
    await withRequestContext({ userId: user.id }, (tx) =>
      createRequirement(tx, { userId: user.id }, projectId, {
        kind: String(form.get("kind") || "task") as "task",
        title: String(form.get("title") ?? ""),
        description: String(form.get("description") ?? ""),
        dueDate: String(form.get("dueDate") ?? ""),
        serviceCategoryId: String(form.get("serviceCategoryId") ?? ""),
        assigneeUserId: String(form.get("assigneeUserId") ?? ""),
      }),
    );
  } catch (err) {
    return { error: toMessage(err) };
  }
  refresh(projectId);
  return { ok: "Angelegt." };
}

export async function setRequirementStatusAction(_: FormState, form: FormData): Promise<FormState> {
  const { user } = await getAppContext();
  const projectId = String(form.get("projectId"));
  try {
    const status = z.enum(["open", "in_progress", "done", "dismissed"]).parse(form.get("status"));
    await withRequestContext({ userId: user.id }, (tx) =>
      setRequirementStatus(tx, { userId: user.id }, projectId, String(form.get("requirementId")), status),
    );
  } catch (err) {
    return { error: toMessage(err) };
  }
  refresh(projectId);
  return undefined;
}

export async function deleteRequirementAction(_: FormState, form: FormData): Promise<FormState> {
  const { user } = await getAppContext();
  const projectId = String(form.get("projectId"));
  try {
    await withRequestContext({ userId: user.id }, (tx) =>
      deleteRequirement(tx, { userId: user.id }, projectId, String(form.get("requirementId"))),
    );
  } catch (err) {
    return { error: toMessage(err) };
  }
  refresh(projectId);
  return undefined;
}
