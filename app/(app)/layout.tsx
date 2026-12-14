import { redirect } from "next/navigation";
import { getAppContext } from "@/lib/session";
import { companyRoleLabel } from "@/domain/access/policies";
import { features } from "@/lib/features";
import { getMessages } from "@/i18n/server";
import { LOCALES, LOCALE_NAMES, format } from "@/i18n/config";
import { setLocaleAction, switchCompanyAction } from "./actions";
import { SignOutButton } from "@/components/sign-out-button";
import { Brand } from "@/components/brand";
import { NavLinks, type NavItem } from "@/components/nav-links";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getAppContext();
  if (!ctx.activeCompany) redirect("/onboarding");
  if (ctx.twoFactorRequired) redirect("/settings/security?required=1");
  const { m, locale } = await getMessages();
  const isProvider = ctx.activeCompany.kind === "provider";

  const nav: NavItem[] = [
    { href: "/dashboard", label: m.nav.dashboard },
    ...(isProvider
      ? [{ href: "/inquiries", label: m.nav.inbox }, { href: "/provider-profile", label: m.nav.providerProfile }]
      : [{ href: "/projects", label: m.nav.projects }, { href: "/inquiries", label: m.nav.inquiries }]),
    { href: "/services", label: m.nav.services },
    { href: "/providers", label: m.nav.providers },
    { href: "/settings/team", label: m.nav.team },
    { href: "/settings/security", label: m.nav.security },
    ...(ctx.user.isPlatformAdmin
      ? [{ href: "/admin/providers", label: m.nav.adminProviders }, { href: "/admin/rules", label: m.nav.adminRules }]
      : []),
  ];
  const soon: NavItem[] = [{ href: "/privacy", label: m.nav.privacy, soon: true }];
  const roleLine = format(m.nav.role, { role: companyRoleLabel[ctx.activeCompany.role] });

  const languageSwitch = features.englishUi && (
    <form action={setLocaleAction} className="flex items-center gap-2">
      <span className="text-xs text-muted">{m.nav.language}:</span>
      {LOCALES.map((l) => (
        <button key={l} name="locale" value={l} aria-pressed={l === locale} className="rounded px-1.5 text-xs text-muted hover:text-text aria-pressed:text-accent">
          {LOCALE_NAMES[l]}
        </button>
      ))}
    </form>
  );

  return (
    <div className="flex min-h-screen">
      <a href="#main" className="sr-only z-50 rounded-lg bg-accent px-4 py-2 text-sm text-accent-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        {m.a11y.skipToContent}
      </a>
      <aside aria-label={m.a11y.sidebar} className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto border-r border-line bg-sidebar md:flex">
        <div className="border-b border-line px-5 py-5">
          <Brand href="/dashboard" tagline={m.brand.tagline} />
        </div>
        <form action={switchCompanyAction} className="border-b border-line px-5 py-4">
          <label className="label" htmlFor="company">{m.nav.company}</label>
          <select id="company" name="companyId" defaultValue={ctx.activeCompany.id} className="input">
            {ctx.companies.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          {ctx.companies.length > 1 && <button className="btn-ghost mt-2 w-full">{m.nav.switchCompany}</button>}
          <p className="mt-2 text-xs text-muted">{roleLine}</p>
        </form>
        <nav className="flex-1 px-3 py-4" aria-label={m.a11y.mainNav}>
          <NavLinks items={[...nav, ...soon]} soonLabel={m.nav.soon} />
        </nav>
        <div className="space-y-3 border-t border-line px-5 py-4 text-sm">
          <div>
            <div className="truncate text-text">{ctx.user.name}</div>
            <div className="truncate text-xs text-muted">{ctx.user.email}</div>
          </div>
          {languageSwitch}
          <SignOutButton className="text-xs text-muted hover:text-text" label={m.nav.signOut} />
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Handy & schmale Fenster: Kopfzeile mit aufklappbarem Menü (die Seitenleiste ist dort ausgeblendet). Logo bewusst außerhalb von <summary>: keine verschachtelten Bedienelemente. */}
        <header className="relative flex items-center justify-between border-b border-line bg-sidebar px-4 py-3 md:hidden">
          <Brand href="/dashboard" tagline={false} />
          <details className="group">
            <summary className="cursor-pointer list-none rounded-lg border border-line px-3 py-1.5 text-sm text-muted group-open:text-accent [&::-webkit-details-marker]:hidden">
              <span className="group-open:hidden">{m.nav.menu}</span>
              <span className="hidden group-open:inline">{m.nav.close}</span>
            </summary>
            <nav className="absolute inset-x-0 top-full z-40 space-y-2 border-b border-line bg-sidebar px-3 pt-2 pb-3 shadow-2xl" aria-label={m.a11y.mainNav}>
              <p className="px-3 text-xs text-muted">{ctx.activeCompany.name} · {companyRoleLabel[ctx.activeCompany.role]}</p>
              <NavLinks items={nav} soonLabel={m.nav.soon} variant="mobile" />
              <div className="flex items-center justify-between px-3">
                <SignOutButton className="py-2 text-sm text-muted hover:text-text" label={m.nav.signOut} />
                {languageSwitch}
              </div>
            </nav>
          </details>
        </header>
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 px-4 py-8 outline-none md:px-10">{children}</main>
      </div>
    </div>
  );
}
