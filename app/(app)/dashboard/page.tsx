import Link from "next/link";
import { getAppContext } from "@/lib/session";
import { withRequestContext } from "@/infra/db/context";
import { listProjects } from "@/domain/projects/service";
import { companyNeedsOverview } from "@/domain/needs/service";
import { openInquiryCount } from "@/domain/matching/service";
import { canManageMembers } from "@/domain/access/policies";
import { PHASE_KEYS, PHASE_LABELS } from "@/domain/projects/catalog";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const ctx = await getAppContext();
  const company = ctx.activeCompany!;
  const { projects, overview, openInquiries } = await withRequestContext({ userId: ctx.user.id }, async (tx) => ({
    projects: await listProjects(tx, company.id),
    overview: await companyNeedsOverview(tx, { userId: ctx.user.id }, company.id),
    openInquiries: await openInquiryCount(tx, company.kind === "provider" ? { providerCompanyId: company.id } : { companyId: company.id }),
  }));
  const active = projects.filter((p) => p.status === "active");
  const nextSteps = overview.perProject
    .flatMap((x) => x.suggestions.filter((s) => s.priority === 1).map((s) => ({ s, project: x.project })))
    .slice(0, 6);

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header>
        <p className="text-sm text-muted">{company.name}</p>
        <h1 className="text-2xl">Guten Tag, {ctx.user.name.split(" ")[0]}</h1>
      </header>

      <section className="grid gap-4 md:grid-cols-3">
        {(
          [
            ["Aktive Projekte", String(active.length), null],
            ["Offene Anforderungen", String(overview.openCount), null],
            ["Laufende Vermittlungen", String(openInquiries), null],
          ] as const
        ).map(([label, value, hint]) => (
          <div key={label} className="card">
            <div className="text-sm text-muted">{label}</div>
            <div className="mt-2 font-display text-3xl tabular-nums">{value}</div>
            {hint && <div className="mt-1 text-xs text-muted">{hint}</div>}
          </div>
        ))}
      </section>

      {nextSteps.length > 0 && (
        <section className="card space-y-4">
          <div>
            <h2 className="text-lg">Wichtige nächste Schritte</h2>
            <p className="mt-1 text-sm text-muted">Aus der aktuellen Phase deiner Projekte erkannt.</p>
          </div>
          <ul className="divide-y divide-line">
            {nextSteps.map(({ s, project }) => (
              <li key={`${project.id}-${s.ruleId}`}>
                <Link href={`/projects/${project.id}/needs`} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
                  <span>
                    <span className="text-sm text-text">{s.title}</span>
                    <span className="block text-xs text-muted">{s.serviceCategoryName}</span>
                  </span>
                  <span className="text-xs text-muted">{project.title} · {project.phaseKey ? PHASE_LABELS[project.phaseKey] : ""}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg">Projekte nach Phase</h2>
          <Link href="/projects" className="text-sm text-accent hover:underline">Alle Projekte</Link>
        </div>
        {active.length ? (
          <ul className="divide-y divide-line">
            {active.map((p) => {
              const idx = p.phaseKey ? PHASE_KEYS.indexOf(p.phaseKey) : -1;
              return (
                <li key={p.id}>
                  <Link href={`/projects/${p.id}`} className="grid gap-2 py-3 sm:grid-cols-[1fr_2fr] sm:items-center">
                    <span className="text-sm text-text">{p.title}</span>
                    <span className="flex items-center gap-3">
                      <span className="flex flex-1 gap-1">
                        {PHASE_KEYS.map((k, i) => (
                          <span key={k} className={`h-1.5 flex-1 rounded-full ${i < idx ? "bg-accent/50" : i === idx ? "bg-accent" : "bg-surface-2"}`} />
                        ))}
                      </span>
                      <span className="w-28 text-right text-xs text-muted">{p.phaseKey ? PHASE_LABELS[p.phaseKey] : "–"}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted">
            Noch kein aktives Projekt.{" "}
            {canManageMembers(company.role) && <Link href="/projects/new" className="text-accent hover:underline">Jetzt ein Filmprojekt anlegen</Link>}
          </p>
        )}
      </section>
    </div>
  );
}
