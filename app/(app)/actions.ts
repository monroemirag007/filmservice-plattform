"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ACTIVE_COMPANY_COOKIE, getAppContext } from "@/lib/session";
import { withRequestContext } from "@/infra/db/context";
import { mailer } from "@/infra/mail/mailer";
import {
  DomainError,
  INVITATION_TTL_DAYS,
  changeMemberRole,
  inviteMember,
  listMembers,
  removeMember,
  revokeInvitation,
} from "@/domain/companies/service";
import { companyRoleLabel, type CompanyRole } from "@/domain/access/policies";

export type ActionState = { error?: string; ok?: string } | undefined;

async function adminContext() {
  const ctx = await getAppContext();
  if (!ctx.activeCompany) redirect("/onboarding");
  return { user: ctx.user, company: ctx.activeCompany };
}

export async function switchCompanyAction(form: FormData) {
  const ctx = await getAppContext();
  const id = String(form.get("companyId"));
  if (ctx.companies.some((c) => c.id === id)) {
    (await cookies()).set(ACTIVE_COMPANY_COOKIE, id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
  }
  revalidatePath("/", "layout");
}

export async function inviteMemberAction(_: ActionState, form: FormData): Promise<ActionState> {
  const { user, company } = await adminContext();
  try {
    const email = String(form.get("email"));
    const role = String(form.get("role")) as "admin" | "member";
    const { token } = await withRequestContext({ userId: user.id }, (tx) =>
      inviteMember(tx, { companyId: company.id, actorId: user.id, actorRole: company.role, input: { email, role } }),
    );
    const url = `${process.env.APP_URL ?? "http://localhost:3000"}/invite/${token}`;
    await mailer.send({
      to: email,
      subject: `Einladung zu ${company.name}`,
      text: `${user.name} lädt dich als ${companyRoleLabel[role]} zu „${company.name}“ ein.\n\nEinladung annehmen (${INVITATION_TTL_DAYS} Tage gültig):\n${url}`,
    });
    revalidatePath("/settings/team");
    return { ok: `Einladung an ${email} verschickt.` };
  } catch (err) {
    if (err instanceof DomainError) return { error: err.message };
    if (err instanceof z.ZodError) return { error: err.issues[0]?.message ?? "Ungültige Eingabe" };
    throw err;
  }
}

export async function revokeInvitationAction(form: FormData) {
  const { user, company } = await adminContext();
  await withRequestContext({ userId: user.id }, (tx) => revokeInvitation(tx, company.id, String(form.get("invitationId"))));
  revalidatePath("/settings/team");
}

async function targetRole(userId: string, companyId: string, targetUserId: string): Promise<CompanyRole> {
  const members = await withRequestContext({ userId }, (tx) => listMembers(tx, companyId));
  const target = members.find((m) => m.userId === targetUserId);
  if (!target) throw new DomainError("Mitglied nicht gefunden.");
  return target.role;
}

export async function removeMemberAction(form: FormData) {
  const { user, company } = await adminContext();
  const targetUserId = String(form.get("userId"));
  const role = await targetRole(user.id, company.id, targetUserId);
  await withRequestContext({ userId: user.id }, (tx) =>
    removeMember(tx, { companyId: company.id, actorRole: company.role, targetUserId, targetRole: role }),
  );
  revalidatePath("/settings/team");
}

export async function changeRoleAction(form: FormData) {
  const { user, company } = await adminContext();
  const targetUserId = String(form.get("userId"));
  const newRole = z.enum(["admin", "member"]).parse(form.get("role"));
  const role = await targetRole(user.id, company.id, targetUserId);
  await withRequestContext({ userId: user.id }, (tx) =>
    changeMemberRole(tx, { companyId: company.id, actorRole: company.role, targetUserId, targetRole: role, newRole }),
  );
  revalidatePath("/settings/team");
}

export async function setLocaleAction(form: FormData) {
  const { isLocale, LOCALE_COOKIE } = await import("@/i18n/config");
  const v = form.get("locale");
  if (isLocale(v)) {
    (await cookies()).set(LOCALE_COOKIE, v, { sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
  }
  revalidatePath("/", "layout");
}
