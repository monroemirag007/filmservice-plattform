"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ACTIVE_COMPANY_COOKIE, requireUser } from "@/lib/session";
import { withRequestContext } from "@/infra/db/context";
import { DomainError, acceptInvitation, createCompany } from "@/domain/companies/service";

type State = { error?: string } | undefined;

async function setActiveCompany(id: string) {
  (await cookies()).set(ACTIVE_COMPANY_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}

export async function createCompanyAction(_: State, form: FormData): Promise<State> {
  const user = await requireUser();
  let id: string;
  try {
    id = await withRequestContext({ userId: user.id }, (tx) =>
      createCompany(tx, {
        kind: String(form.get("kind")) as "production" | "provider",
        name: String(form.get("name") ?? ""),
        country: String(form.get("country") ?? ""),
      }),
    );
  } catch (err) {
    if (err instanceof z.ZodError) return { error: err.issues[0]?.message ?? "Ungültige Eingabe" };
    throw err;
  }
  await setActiveCompany(id);
  redirect("/dashboard");
}

export async function acceptInvitationAction(_: State, form: FormData): Promise<State> {
  const user = await requireUser();
  let companyId: string;
  try {
    companyId = await withRequestContext({ userId: user.id }, (tx) => acceptInvitation(tx, String(form.get("token"))));
  } catch (err) {
    if (err instanceof DomainError) return { error: err.message };
    throw err;
  }
  await setActiveCompany(companyId);
  redirect("/dashboard");
}
