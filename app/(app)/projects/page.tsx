import Link from "next/link";
import { getAppContext } from "@/lib/session";
import { withRequestContext } from "@/infra/db/context";
import { listProjects } from "@/domain/projects/service";
import { canManageMembers } from "@/domain/access/policies";
import { getCompanyPlan } from "@/domain/plans/service";
import { BUDGET_BANDS, PHASE_KEYS, PHASE_LABELS, PROJECT_STATUS, PROJECT_TYPES, countryName, labelOf } from "@/domain/projects/catalog";

export const metadata = { title: "Meine Projekte" };

const statusStyle: Record<string, string> = {
  active: "border-ok/40 text-ok",
  on_hold: "border-warn/40 text-warn",
  completed: "border-line text-muted",
  deletion_pending: "border-danger/40 text-danger",
};

export default async function ProjectsPage() {
  const { user, activeCompany } = await getAppContext();
  const company = activeCompany!;
  const { projects, plan } = await withRequestContext({ userId: user.id }, async (tx) => ({
    projects: await listProjects(tx, company.id),
    plan: await getCompanyPlan(tx, company.id),
  }));
  const canCreate = canManageMembers(company.role);

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">{company.name}</p>
          <h1 className="text-2xl">Meine Projekte</h1>
        </div>
        {canCreate && !plan.atLimit && <Link href="/projects/new" className="btn-primary">+ Neues Projekt</Link>}
        {canCreate && plan.atLimit && (
          <p className="max-w-xs text-xs text-warn sm:text-right">
            Plan {plan.name}: {plan.activeProjects} von {plan.features.maxActiveProjects} aktiven Projekten. Schließe oder pausiere ein Projekt, um ein neues zu starten.
          </p>
        )}
      </header>

      {projects.length === 0 ? (
        <div className="card text-center">
          <h2 className="text-lg">Noch kein Projekt</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            {canCreate
              ? "Lege dein erstes Filmprojekt an. In drei kurzen Schritten erfasst du Art, Produktionsstand und Budgetrahmen."
              : "Sobald dich die Projektleitung zu einem Projekt hinzufügt, erscheint es hier."}
          </p>
          {canCreate && <Link href="/projects/new" className="btn-primary mt-6">Filmprojekt anlegen</Link>}
        </div>
      ) : (
        <ul className="grid gap-4">
          {projects.map((p) => {
            const phaseIndex = p.phaseKey ? PHASE_KEYS.indexOf(p.phaseKey) : -1;
            return (
              <li key={p.id}>
                <Link href={`/projects/${p.id}`} className="card block transition hover:border-accent/50">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg text-text">{p.title}</h2>
                      <p className="mt-1 text-sm text-muted">
                        {labelOf(PROJECT_TYPES, p.projectType)} · {p.countries.map((c) => countryName(c.code)).filter((v, i, a) => a.indexOf(v) === i).join(", ")} · {labelOf(BUDGET_BANDS, p.budgetBand)}
                      </p>
                    </div>
                    <span className={`rounded-full border px-2.5 py-0.5 text-xs ${statusStyle[p.status] ?? ""}`}>{labelOf(PROJECT_STATUS, p.status)}</span>
                  </div>
                  <div className="mt-5 flex gap-1" aria-label={`Phase: ${p.phaseKey ? PHASE_LABELS[p.phaseKey] : "–"}`}>
                    {PHASE_KEYS.map((k, i) => (
                      <span key={k} className={`h-1.5 flex-1 rounded-full ${i < phaseIndex ? "bg-accent/50" : i === phaseIndex ? "bg-accent" : "bg-surface-2"}`} />
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-muted">Phase: <span className="text-text">{p.phaseKey ? PHASE_LABELS[p.phaseKey] : "–"}</span></p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
