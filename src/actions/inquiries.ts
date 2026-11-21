"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAppContext } from "@/lib/session";
import { withRequestContext } from "@/infra/db/context";
import { mailer } from "@/infra/mail/mailer";
import { DomainError } from "@/domain/shared/errors";
import { closeInquiry, postMessage, respond, sendInquiry, toggleShortlist, type Notification } from "@/domain/matching/service";
import { SHARE_FIELD_KEYS, type ShareFieldKey } from "@/domain/matching/share";

type FormState = { error?: string; ok?: string } | undefined;
const appUrl = () => process.env.APP_URL ?? "http://localhost:3000";

function toMessage(err: unknown): string {
  if (err instanceof DomainError) return err.message;
  if (err instanceof z.ZodError) return err.issues[0]?.message ?? "Bitte die Eingaben prüfen.";
  throw err;
}

/** E-Mails erst NACH erfolgreichem Commit verschicken; ein Mailfehler macht die Vermittlung nicht rückgängig. */
async function deliver(list: Notification[]) {
  for (const n of list) {
    try {
      await mailer.send(n);
    } catch (err) {
      console.error("[mail] Versand fehlgeschlagen", err instanceof Error ? err.message : err);
    }
  }
}

export async function shortlistAction(_: FormState, form: FormData): Promise<FormState> {
  const { user } = await getAppContext();
  const projectId = String(form.get("projectId"));
  const requirementId = String(form.get("requirementId"));
  try {
    await withRequestContext({ userId: user.id }, (tx) =>
      toggleShortlist(tx, { userId: user.id }, projectId, requirementId, String(form.get("providerId"))),
    );
  } catch (err) {
    return { error: toMessage(err) };
  }
  revalidatePath(`/projects/${projectId}/needs/${requirementId}`);
  return undefined;
}

export async function sendInquiryAction(_: FormState, form: FormData): Promise<FormState> {
  const { user } = await getAppContext();
  const projectId = String(form.get("projectId"));
  let id: string;
  try {
    const fields = SHARE_FIELD_KEYS.filter((k) => form.get(`share_${k}`) === "on") as ShareFieldKey[];
    const res = await withRequestContext({ userId: user.id }, (tx) =>
      sendInquiry(tx, { userId: user.id }, {
        projectId,
        requirementId: String(form.get("requirementId")),
        providerId: String(form.get("providerId")),
        fields,
        message: String(form.get("message") ?? ""),
        confirmed: (form.get("confirmed") === "on") as true,
      }, appUrl()),
    );
    id = res.id;
    await deliver(res.notifications);
  } catch (err) {
    return { error: toMessage(err) };
  }
  revalidatePath(`/projects/${projectId}`);
  redirect(`/inquiries/${id}?sent=1`);
}

export async function respondAction(_: FormState, form: FormData): Promise<FormState> {
  const { user } = await getAppContext();
  const id = String(form.get("inquiryId"));
  try {
    const decision = z.enum(["accepted", "declined"]).parse(form.get("decision"));
    const res = await withRequestContext({ userId: user.id }, (tx) =>
      respond(tx, { userId: user.id }, id, decision, String(form.get("message") ?? "") || null, appUrl()),
    );
    await deliver(res.notifications);
  } catch (err) {
    return { error: toMessage(err) };
  }
  revalidatePath(`/inquiries/${id}`);
  return { ok: "Antwort gesendet." };
}

export async function postMessageAction(_: FormState, form: FormData): Promise<FormState> {
  const { user } = await getAppContext();
  const id = String(form.get("inquiryId"));
  try {
    await withRequestContext({ userId: user.id }, (tx) => postMessage(tx, { userId: user.id }, id, String(form.get("body") ?? "")));
  } catch (err) {
    return { error: toMessage(err) };
  }
  revalidatePath(`/inquiries/${id}`);
  return { ok: "Gesendet." };
}

export async function closeInquiryAction(_: FormState, form: FormData): Promise<FormState> {
  const { user } = await getAppContext();
  const id = String(form.get("inquiryId"));
  try {
    await withRequestContext({ userId: user.id }, (tx) =>
      closeInquiry(tx, { userId: user.id }, id, {
        outcome: String(form.get("outcome")) as "won",
        rating: form.get("rating") ? Number(form.get("rating")) : undefined,
        comment: String(form.get("comment") ?? "") || undefined,
      }),
    );
  } catch (err) {
    return { error: toMessage(err) };
  }
  revalidatePath(`/inquiries/${id}`);
  return { ok: "Vermittlung abgeschlossen. Danke für die Rückmeldung." };
}
