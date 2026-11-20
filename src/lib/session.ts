import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";
import { withRequestContext } from "@/infra/db/context";
import { listMyCompanies, type MyCompany } from "@/domain/companies/service";
import { requiresTwoFactor } from "@/domain/access/policies";

export const ACTIVE_COMPANY_COOKIE = "active_company";

export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/login");
  return session.user;
}

export type AppContext = {
  user: Awaited<ReturnType<typeof requireUser>>;
  companies: MyCompany[];
  activeCompany: MyCompany | null;
  twoFactorRequired: boolean;
};

/** Benutzer + Firmen + aktive Firma (Cookie, gegen Mitgliedschaften geprüft). */
export const getAppContext = cache(async (): Promise<AppContext> => {
  const user = await requireUser();
  const companies = await withRequestContext({ userId: user.id }, (tx) => listMyCompanies(tx, user.id));
  const wanted = (await cookies()).get(ACTIVE_COMPANY_COOKIE)?.value;
  const activeCompany = companies.find((c) => c.id === wanted) ?? companies[0] ?? null;
  const twoFactorRequired =
    requiresTwoFactor({
      isPlatformAdmin: Boolean(user.isPlatformAdmin),
      companyRoles: companies.map((c) => c.role),
    }) && !user.twoFactorEnabled;
  return { user, companies, activeCompany, twoFactorRequired };
});
