import Link from "next/link";
import { redirect } from "next/navigation";
import { getAppContext } from "@/lib/session";
import { companyRoleLabel } from "@/domain/access/policies";
import { switchCompanyAction } from "./actions";
import { SignOutButton } from "@/components/sign-out-button";
import { Brand } from "@/components/brand";

const nav = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/projects", label: "Meine Projekte" },
  { href: "/services", label: "Services" },
  { href: "/providers", label: "Anbieter" },
  { href: "/inquiries", label: "Vermittlungen", soon: true },
  { href: "/settings/team", label: "Unternehmen & Team" },
  { href: "/settings/security", label: "Sicherheit" },
  { href: "/privacy", label: "Daten & Datenschutz", soon: true },
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getAppContext();
  if (!ctx.activeCompany) redirect("/onboarding");
  if (ctx.twoFactorRequired) redirect("/settings/security?required=1");

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-line bg-sidebar md:flex">
        <div className="border-b border-line px-5 py-5">
          <Brand href="/dashboard" />
        </div>
        <form action={switchCompanyAction} className="border-b border-line px-5 py-4">
          <label className="label" htmlFor="company">Unternehmen</label>
          <select id="company" name="companyId" defaultValue={ctx.activeCompany.id} className="input">
            {ctx.companies.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          {ctx.companies.length > 1 && <button className="btn-ghost mt-2 w-full">Wechseln</button>}
          <p className="mt-2 text-xs text-muted">Rolle: {companyRoleLabel[ctx.activeCompany.role]}</p>
        </form>
        <nav className="flex-1 space-y-0.5 px-3 py-4">
          {[
            ...nav,
            ...(ctx.activeCompany.kind === "provider" ? [{ href: "/provider-profile", label: "Anbieterprofil" }] : []),
            ...(ctx.user.isPlatformAdmin ? [{ href: "/admin/providers", label: "Anbieter verwalten (Admin)" }, { href: "/admin/rules", label: "Regelwerk (Admin)" }] : []),
          ].map((item: { href: string; label: string; soon?: boolean }) =>
            item.soon ? (
              <span key={item.href} className="flex items-center justify-between rounded-lg px-3 py-2 text-sm text-muted/50">
                {item.label}
                <span className="text-[10px] tracking-wider uppercase">bald</span>
              </span>
            ) : (
              <Link key={item.href} href={item.href} className="block rounded-lg px-3 py-2 text-sm text-muted hover:bg-surface-2 hover:text-text">
                {item.label}
              </Link>
            ),
          )}
        </nav>
        <div className="border-t border-line px-5 py-4 text-sm">
          <div className="truncate text-text">{ctx.user.name}</div>
          <div className="truncate text-xs text-muted">{ctx.user.email}</div>
          <SignOutButton className="mt-3 text-xs text-muted hover:text-text" />
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Handy & schmale Fenster: Kopfzeile mit aufklappbarem Menü (die Seitenleiste ist dort ausgeblendet) */}
        <details className="group border-b border-line bg-sidebar md:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 [&::-webkit-details-marker]:hidden">
            <Brand href="/dashboard" tagline={false} />
            <span className="rounded-lg border border-line px-3 py-1.5 text-sm text-muted group-open:text-accent">
              <span className="group-open:hidden">Menü</span>
              <span className="hidden group-open:inline">Schließen</span>
            </span>
          </summary>
          <nav className="space-y-0.5 px-3 pb-3" aria-label="Hauptnavigation">
            <p className="px-3 pb-2 text-xs text-muted">{ctx.activeCompany.name} · {companyRoleLabel[ctx.activeCompany.role]}</p>
            {nav
              .filter((item) => !item.soon)
              .map((item) => (
                <Link key={item.href} href={item.href} className="block rounded-lg px-3 py-2 text-sm text-text hover:bg-surface-2">
                  {item.label}
                </Link>
              ))}
            <SignOutButton className="block px-3 py-2 text-sm text-muted hover:text-text" />
          </nav>
        </details>
        <main className="min-w-0 flex-1 px-4 py-8 md:px-10">{children}</main>
      </div>
    </div>
  );
}
