import {
  BUDGET_BANDS,
  COUNTRY_ROLES,
  DISTRIBUTION_CHANNELS,
  GENRES,
  PHASE_LABELS,
  countryName,
  labelOf,
} from "@/domain/projects/catalog";
import { PhaseBar, StatusControl } from "@/components/projects/project-controls";
import { changePhaseAction, setStatusAction } from "../actions";
import { loadProject } from "./load";

const fmtDate = (d: string | null) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString("de-DE") : "–");

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs tracking-wide text-muted uppercase">{label}</dt>
      <dd className="mt-1 text-sm text-text">{children}</dd>
    </div>
  );
}

export default async function ProjectOverview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { project: p } = await loadProject(id);

  const byCountry = new Map<string, string[]>();
  for (const c of p.countries) byCountry.set(c.code, [...(byCountry.get(c.code) ?? []), labelOf(COUNTRY_ROLES, c.role)]);

  return (
    <div className="space-y-6">
      <section className="card space-y-4">
        <h2 className="text-lg">Produktionsphase</h2>
        <PhaseBar projectId={p.id} current={p.phaseKey} canManage={p.access.canManage} action={changePhaseAction} />
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card space-y-5 lg:col-span-2">
          <h2 className="text-lg">Projektdaten</h2>
          <dl className="grid gap-5 sm:grid-cols-2">
            <Fact label="Genres">{p.genres.length ? p.genres.map((g) => labelOf(GENRES, g)).join(", ") : "–"}</Fact>
            <Fact label="Budgetspanne">{labelOf(BUDGET_BANDS, p.budgetBand)}</Fact>
            <Fact label="Zeitraum">
              {p.plannedStart || p.plannedEnd ? `${fmtDate(p.plannedStart)} – ${fmtDate(p.plannedEnd)}` : <span className="text-muted">Noch offen</span>}
            </Fact>
            <Fact label="Geplante Auswertung">
              {p.distributionChannels.length ? p.distributionChannels.map((d) => labelOf(DISTRIBUTION_CHANNELS, d)).join(", ") : "–"}
            </Fact>
            <Fact label="Länder">
              <ul className="space-y-1">
                {[...byCountry].map(([code, roles]) => (
                  <li key={code}>{countryName(code)} <span className="text-muted">· {roles.join(", ")}</span></li>
                ))}
              </ul>
            </Fact>
            <Fact label="Drehorte">
              {p.locations.length ? (
                <ul className="space-y-1">
                  {p.locations.map((l) => (
                    <li key={l.id}>
                      {[l.city, l.region, countryName(l.countryCode)].filter(Boolean).join(", ")}
                      {l.description && <span className="text-muted"> · {l.description}</span>}
                    </li>
                  ))}
                </ul>
              ) : "–"}
            </Fact>
          </dl>
          {p.description && (
            <div className="border-t border-line pt-4">
              <p className="text-xs tracking-wide text-muted uppercase">Kurzbeschreibung</p>
              <p className="mt-1 text-sm whitespace-pre-line">{p.description}</p>
            </div>
          )}
        </section>

        <aside className="space-y-6">
          <section className="card space-y-3">
            <h2 className="text-lg">Nächste Schritte</h2>
            <p className="text-sm text-muted">
              Hier erscheinen ab Phase 4 die passenden Bedarfe für die Phase „{p.phaseKey ? PHASE_LABELS[p.phaseKey] : "–"}“, z. B. Versicherung oder Drehgenehmigungen.
            </p>
          </section>
          {p.access.canManage && (
            <section className="card space-y-3">
              <h2 className="text-lg">Status</h2>
              <StatusControl projectId={p.id} status={p.status} action={setStatusAction} />
            </section>
          )}
          <section className="card space-y-3">
            <h2 className="text-lg">Verlauf</h2>
            <ol className="space-y-2 text-sm">
              {p.history.map((h, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span className={i === 0 ? "text-text" : "text-muted"}>{PHASE_LABELS[h.phaseKey]}</span>
                  <span className="text-xs text-muted tabular-nums">{h.enteredAt.toLocaleDateString("de-DE")}</span>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}
