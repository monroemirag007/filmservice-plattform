import Link from "next/link";
import { getAppContext } from "@/lib/session";
import { withRequestContext } from "@/infra/db/context";
import { listProjects } from "@/domain/projects/service";
import { attentionItems, companyNeedsOverview } from "@/domain/needs/service";
import { listInquiries } from "@/domain/matching/service";
import { getProviderForCompany } from "@/domain/providers/service";
import { listMembers } from "@/domain/companies/service";
import { getCompanyPlan, type CompanyPlan } from "@/domain/plans/service";
import { canManageMembers } from "@/domain/access/policies";
import { PHASE_KEYS, PHASE_LABELS } from "@/domain/projects/catalog";
import { getMessages } from "@/i18n/server";
import { format } from "@/i18n/config";
import type { Messages } from "@/i18n/messages/de";
import { InquiryList } from "@/components/matching/inquiry-list";
import { VerificationBadge } from "@/components/providers/badges";

export const metadata = { title: "Dashboard" };

const OPEN = (s: string) => s !== "closed" && s !== "declined";

function Stat({ label, value, hint, href, tone }: { label: string; value: number; hint?: string | null; href?: string; tone?: "danger" | "accent" }) {
  const body = (
    <>
      <span className="block text-xs text-muted sm:text-sm">{label}</span>
      <span className="mt-1 block font-display text-2xl tabular-nums sm:mt-2 sm:text-3xl">{value}</span>
      {hint && <span className={`mt-1 block text-xs ${tone === "danger" ? "text-danger" : tone === "accent" ? "text-accent" : "text-muted"}`}>{hint}</span>}
    </>
  );
  return href ? (
    <Link href={href} className="card block p-3 transition hover:border-accent/50 sm:p-6">{body}</Link>
  ) : (
    <div className="card p-3 sm:p-6">{body}</div>
  );
}

function PlanBar({ plan, m }: { plan: CompanyPlan; m: Messages }) {
  const max = plan.features.maxActiveProjects;
  return (
    <section aria-label={format(m.plan.label, { name: plan.name })} className={`rounded-xl border px-4 py-3 text-sm ${plan.atLimit ? "border-warn/50 bg-warn/5" : "border-line bg-surface"}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <span>
          <span className="eyebrow mr-3">{format(m.plan.label, { name: plan.name })}</span>
          <span className="text-text">{max === null ? format(m.plan.usageUnlimited, { n: plan.activeProjects }) : format(m.plan.usage, { n: plan.activeProjects, max })}</span>
        </span>
        {max !== null && (
          <span className="flex w-40 gap-1" aria-hidden="true">
            {Array.from({ length: Math.min(max, 10) }, (_, i) => (
              <span key={i} className={`h-1.5 flex-1 rounded-full ${i < plan.activeProjects ? (plan.atLimit ? "bg-warn" : "bg-accent") : "bg-surface-2"}`} />
            ))}
          </span>
        )}
      </div>
      {plan.atLimit && <p className="mt-2 text-xs text-warn">{m.plan.atLimit} {plan.key === "free" ? m.plan.upgradeSoon : ""}</p>}
    </section>
  );
}

export default async function DashboardPage() {
  const ctx = await getAppContext();
  const company = ctx.activeCompany!;
  const { m, intl } = await getMessages();
  const firstName = ctx.user.name.split(" ")[0] ?? ctx.user.name;

  if (company.kind === "provider") return <ProviderDashboard userId={ctx.user.id} company={company} firstName={firstName} m={m} />;

  const isAdmin = canManageMembers(company.role);
  const data = await withRequestContext({ userId: ctx.user.id }, async (tx) => ({
    plan: await getCompanyPlan(tx, company.id),
    projects: await listProjects(tx, company.id),
    overview: await companyNeedsOverview(tx, { userId: ctx.user.id }, company.id),
    attention: await attentionItems(tx, { userId: ctx.user.id }, company.id),
    inquiries: await listInquiries(tx, { companyId: company.id }),
    members: isAdmin ? (await listMembers(tx, company.id)).length : 0,
  }));
  const { plan, projects, overview, attention, inquiries, members } = data;
  const active = projects.filter((p) => p.status === "active");
  const openInquiries = inquiries.filter((i) => OPEN(i.status));
  const answered = openInquiries.filter((i) => i.status === "accepted" || i.status === "in_contact").length;
  const overdue = attention.filter((a) => a.overdue).length;
  const nextSteps = overview.perProject
    .flatMap((x) => x.suggestions.filter((s) => s.priority === 1).map((s) => ({ s, project: x.project })))
    .slice(0, 5);
  const fmtDate = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(intl);

  const steps = [
    { key: "project", done: projects.length > 0, href: "/projects/new" },
    { key: "needs", done: overview.openCount > 0 || inquiries.length > 0, href: active[0] ? `/projects/${active[0].id}/needs` : "/projects" },
    { key: "inquiry", done: inquiries.length > 0, href: active[0] ? `/projects/${active[0].id}/needs` : "/projects" },
    { key: "team", done: members > 1, href: "/settings/team" },
  ] as const;
  const showOnboarding = isAdmin && steps.some((s) => !s.done);
  const nextStep = steps.find((s) => !s.done)?.key;

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">{company.name}</p>
          <h1 className="text-2xl">{format(m.dashboard.greeting, { name: firstName })}</h1>
        </div>
      </header>

      {isAdmin && <PlanBar plan={plan} m={m} />}

      {showOnboarding && (
        <section className="card space-y-4 border-accent/40" aria-labelledby="onb-title">
          <div>
            <h2 id="onb-title" className="text-lg">{m.dashboard.onboarding.title}</h2>
            <p className="mt-1 text-sm text-muted">{m.dashboard.onboarding.hint}</p>
          </div>
          <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((s, i) => {
              const t = m.dashboard.onboarding.steps[s.key];
              const isNext = s.key === nextStep;
              return (
                <li key={s.key}>
                  <Link
                    href={s.href}
                    className={`flex h-full flex-col gap-2 rounded-lg border p-3 transition hover:border-accent/60 ${isNext ? "border-accent/60 bg-accent/5" : "border-line"}`}
                  >
                    <span className="flex items-center gap-2 text-xs">
                      <span aria-hidden="true" className={`grid h-6 w-6 place-items-center rounded-full border text-xs ${s.done ? "border-ok bg-ok/15 text-ok" : isNext ? "border-accent text-accent" : "border-line text-muted"}`}>
                        {s.done ? "✓" : i + 1}
                      </span>
                      <span className={s.done ? "text-ok" : isNext ? "text-accent" : "text-muted"}>
                        {s.done ? m.dashboard.onboarding.done : isNext ? m.dashboard.onboarding.next : ""}
                      </span>
                    </span>
                    <span className={`text-sm ${s.done ? "text-muted line-through" : "text-text"}`}>{t.title}</span>
                    <span className="text-xs text-muted">{t.text}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      <section className="grid grid-cols-3 gap-2 sm:gap-4" aria-label={m.a11y.stats}>
        <Stat label={m.dashboard.stats.activeProjects} value={active.length} href="/projects" />
        <Stat
          label={m.dashboard.stats.openRequirements}
          value={overview.openCount}
          hint={overdue ? format(m.dashboard.stats.overdue, { n: overdue }) : null}
          tone="danger"
        />
        <Stat
          label={m.dashboard.stats.runningInquiries}
          value={openInquiries.length}
          href="/inquiries"
          hint={answered ? format(m.dashboard.stats.waitingForYou, { n: answered }) : null}
          tone="accent"
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card space-y-3" aria-labelledby="att-title">
          <div>
            <h2 id="att-title" className="text-lg">{m.dashboard.attention.title}</h2>
            <p className="mt-1 text-sm text-muted">{m.dashboard.attention.hint}</p>
          </div>
          {attention.length ? (
            <ul className="divide-y divide-line">
              {attention.slice(0, 6).map((a) => (
                <li key={a.id}>
                  <Link href={`/projects/${a.projectId}/needs`} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2.5">
                    <span className="min-w-0">
                      <span className="block text-sm text-text">{a.title}</span>
                      <span className="block text-xs text-muted">
                        {a.projectTitle}{a.serviceCategoryName ? ` · ${a.serviceCategoryName}` : ""}{a.mine ? ` · ${m.dashboard.attention.mine}` : ""}
                      </span>
                    </span>
                    {a.dueDate && (
                      <span className={`text-xs whitespace-nowrap ${a.overdue ? "text-danger" : "text-muted"}`}>
                        {format(m.dashboard.attention.due, { date: fmtDate(a.dueDate) })}{a.overdue ? ` · ${m.dashboard.attention.overdue}` : ""}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">{m.dashboard.attention.empty}</p>
          )}
        </section>

        <section className="card space-y-3" aria-labelledby="next-title">
          <div>
            <h2 id="next-title" className="text-lg">{m.dashboard.nextSteps.title}</h2>
            <p className="mt-1 text-sm text-muted">{m.dashboard.nextSteps.hint}</p>
          </div>
          {nextSteps.length ? (
            <ul className="divide-y divide-line">
              {nextSteps.map(({ s, project }) => (
                <li key={`${project.id}-${s.ruleId}`}>
                  <Link href={`/projects/${project.id}/needs`} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2.5">
                    <span className="min-w-0">
                      <span className="block text-sm text-text">{s.title}</span>
                      <span className="block text-xs text-muted">{s.serviceCategoryName}</span>
                    </span>
                    <span className="text-xs text-muted">{project.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">{m.dashboard.nextSteps.empty}</p>
          )}
        </section>
      </div>

      <section className="space-y-3" aria-labelledby="inq-title">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="inq-title" className="text-lg">{m.dashboard.inquiries.title}</h2>
          {inquiries.length > 0 && <Link href="/inquiries" className="text-sm text-accent hover:underline">{m.dashboard.inquiries.all}</Link>}
        </div>
        <InquiryList rows={openInquiries.slice(0, 5)} side="project" empty={m.dashboard.inquiries.empty} />
      </section>

      <section className="card space-y-4" aria-labelledby="proj-title">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="proj-title" className="text-lg">{m.dashboard.projects.title}</h2>
          <Link href="/projects" className="text-sm text-accent hover:underline">{m.dashboard.projects.all}</Link>
        </div>
        {active.length ? (
          <ul className="divide-y divide-line">
            {active.map((p) => {
              const idx = p.phaseKey ? PHASE_KEYS.indexOf(p.phaseKey) : -1;
              const phase = p.phaseKey ? PHASE_LABELS[p.phaseKey] : "–";
              return (
                <li key={p.id}>
                  <Link href={`/projects/${p.id}`} className="grid gap-2 py-3 sm:grid-cols-[1fr_2fr] sm:items-center">
                    <span className="text-sm text-text">{p.title}</span>
                    <span className="flex items-center gap-3">
                      <span className="flex flex-1 gap-1" role="img" aria-label={format(m.dashboard.projects.phase, { phase })}>
                        {PHASE_KEYS.map((k, i) => (
                          <span key={k} className={`h-1.5 flex-1 rounded-full ${i < idx ? "bg-accent/50" : i === idx ? "bg-accent" : "bg-surface-2"}`} />
                        ))}
                      </span>
                      <span className="w-32 text-right text-xs text-muted" aria-hidden="true">{phase}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted">
            {isAdmin ? (
              <>
                {m.dashboard.projects.empty}{" "}
                {plan.atLimit ? null : <Link href="/projects/new" className="text-accent hover:underline">{m.dashboard.projects.create}</Link>}
              </>
            ) : (
              m.dashboard.onboarding.noRights
            )}
          </p>
        )}
      </section>
    </div>
  );
}

async function ProviderDashboard({
  userId,
  company,
  firstName,
  m,
}: {
  userId: string;
  company: { id: string; name: string; role: string };
  firstName: string;
  m: Messages;
}) {
  const { profile, inquiries } = await withRequestContext({ userId }, async (tx) => ({
    profile: await getProviderForCompany(tx, company.id),
    inquiries: await listInquiries(tx, { providerCompanyId: company.id }),
  }));
  const fresh = inquiries.filter((i) => i.status === "sent");
  const running = inquiries.filter((i) => OPEN(i.status) && i.status !== "sent");
  const closed = inquiries.filter((i) => !OPEN(i.status));
  const canEdit = company.role === "owner" || company.role === "admin";
  const p = m.dashboard.provider;

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header>
        <p className="text-sm text-muted">{company.name}</p>
        <h1 className="text-2xl">{format(m.dashboard.greeting, { name: firstName })}</h1>
      </header>

      <section className="card flex flex-wrap items-center justify-between gap-4" aria-labelledby="prof-title">
        <div className="space-y-1">
          <h2 id="prof-title" className="text-lg">{p.profileTitle}</h2>
          {profile ? (
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
              <VerificationBadge status={profile.verificationStatus} />
              {profile.active ? p.profileVisible : p.profileHidden}
            </p>
          ) : (
            <p className="text-sm text-muted">{p.profileMissing}</p>
          )}
        </div>
        {canEdit && <Link href="/provider-profile" className={profile ? "btn-ghost" : "btn-primary"}>{profile ? p.editProfile : p.createProfile}</Link>}
      </section>

      <section className="grid grid-cols-3 gap-2 sm:gap-4" aria-label={m.a11y.stats}>
        <Stat label={p.newInquiries} value={fresh.length} href="/inquiries" tone="accent" hint={fresh.length ? p.openInbox : null} />
        <Stat label={p.runningInquiries} value={running.length} href="/inquiries" />
        <Stat label={p.closedInquiries} value={closed.length} />
      </section>

      <section className="space-y-3" aria-labelledby="inbox-title">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="inbox-title" className="text-lg">{m.nav.inbox}</h2>
          {inquiries.length > 0 && <Link href="/inquiries" className="text-sm text-accent hover:underline">{p.openInbox}</Link>}
        </div>
        <InquiryList rows={[...fresh, ...running].slice(0, 6)} side="provider" empty={p.emptyInbox} />
      </section>
    </div>
  );
}

