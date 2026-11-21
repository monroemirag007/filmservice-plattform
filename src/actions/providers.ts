"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAppContext } from "@/lib/session";
import { withRequestContext } from "@/infra/db/context";
import { serviceCategories } from "@/infra/db/schema";
import { DomainError } from "@/domain/shared/errors";
import { importProviders, reviewProvider, saveCuratedProvider, saveOwnProfile } from "@/domain/providers/service";
import { CsvProviderSource } from "@/domain/providers/sources";
import { CRITERION_KEYS } from "@/domain/providers/verification";

type FormState = { error?: string; ok?: string } | undefined;

function toMessage(err: unknown): string {
  if (err instanceof DomainError) return err.message;
  if (err instanceof z.ZodError) return err.issues[0]?.message ?? "Bitte die Eingaben prüfen.";
  if (err instanceof SyntaxError) return "Die Eingaben konnten nicht gelesen werden.";
  throw err;
}

async function requireAdmin() {
  const ctx = await getAppContext();
  if (!ctx.user.isPlatformAdmin) throw new DomainError("Nur für Plattform-Admins.");
  return ctx.user;
}

export async function saveOwnProfileAction(_: FormState, form: FormData): Promise<FormState> {
  const { user, activeCompany } = await getAppContext();
  try {
    if (!activeCompany || !["owner", "admin"].includes(activeCompany.role)) throw new DomainError("Nur Inhaber und Administratoren pflegen das Profil.");
    await withRequestContext({ userId: user.id }, (tx) =>
      saveOwnProfile(tx, { userId: user.id, companyId: activeCompany.id }, JSON.parse(String(form.get("payload")))),
    );
  } catch (err) {
    return { error: toMessage(err) };
  }
  revalidatePath("/provider-profile");
  return { ok: "Profil gespeichert." };
}

export async function saveCuratedAction(_: FormState, form: FormData): Promise<FormState> {
  let id: string;
  try {
    const user = await requireAdmin();
    const existing = String(form.get("providerId") ?? "") || undefined;
    id = await withRequestContext({ userId: user.id }, (tx) =>
      saveCuratedProvider(tx, { userId: user.id }, JSON.parse(String(form.get("payload"))), existing),
    );
  } catch (err) {
    return { error: toMessage(err) };
  }
  revalidatePath("/admin/providers");
  redirect(`/admin/providers/${id}`);
}

export async function reviewAction(_: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("providerId"));
  try {
    const user = await requireAdmin();
    const basis = CRITERION_KEYS.filter((k) => form.get(`basis_${k}`) === "on");
    const evidence = Object.fromEntries(CRITERION_KEYS.map((k) => [k, String(form.get(`evidence_${k}`) ?? "")]));
    await withRequestContext({ userId: user.id }, (tx) =>
      reviewProvider(tx, { userId: user.id }, id, {
        basis,
        evidence,
        note: String(form.get("note") ?? ""),
        status: String(form.get("status")) as "pending",
        active: form.get("active") === "on",
        isPartner: form.get("isPartner") === "on",
      }),
    );
  } catch (err) {
    return { error: toMessage(err) };
  }
  revalidatePath(`/admin/providers/${id}`);
  revalidatePath("/admin/providers");
  revalidatePath("/providers");
  return { ok: "Prüfung gespeichert." };
}

export async function importCsvAction(_: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await requireAdmin();
    const file = form.get("file");
    const text = file instanceof File && file.size ? await file.text() : String(form.get("csv") ?? "");
    if (!text.trim()) throw new DomainError("Bitte eine CSV-Datei wählen oder Zeilen einfügen.");
    if (text.length > 500_000) throw new DomainError("Die Datei ist zu groß (max. 500 KB).");
    const res = await withRequestContext({ userId: user.id }, async (tx) => {
      const known = new Set((await tx.select({ key: serviceCategories.key }).from(serviceCategories)).map((c) => c.key));
      return importProviders(tx, { userId: user.id }, new CsvProviderSource(text, known));
    });
    revalidatePath("/admin/providers");
    const issues = res.issues.map((i) => `Zeile ${i.line}: ${i.message}`).join(" · ");
    return {
      ok: `${res.created} neu, ${res.updated} aktualisiert – alle unsichtbar, bis du sie prüfst.`,
      ...(issues ? { error: `Übersprungen: ${issues}` } : {}),
    };
  } catch (err) {
    return { error: toMessage(err) };
  }
}
