import { redirect } from "next/navigation";
import { withRequestContext } from "@/infra/db/context";
import { getFinancials } from "@/domain/projects/service";
import { BUDGET_BANDS, FINANCING_STATUS, labelOf } from "@/domain/projects/catalog";
import { ActionForm } from "@/components/action-form";
import { saveFinancialsAction } from "../../actions";
import { loadProject } from "../load";

export const metadata = { title: "Finanzen" };

export default async function FinancialsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, project: p } = await loadProject(id);
  if (!p.access.canViewFinancials) redirect(`/projects/${id}`);
  const fin = await withRequestContext({ userId: user.id }, (tx) => getFinancials(tx, { userId: user.id }, id));

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <section className="card space-y-5 lg:col-span-2">
        <div>
          <h2 className="text-lg">Vertrauliche Finanzdaten</h2>
          <p className="mt-1 text-sm text-muted">Budgetspanne laut Projekt: <span className="text-text">{labelOf(BUDGET_BANDS, p.budgetBand)}</span></p>
        </div>
        <ActionForm action={saveFinancialsAction} className="space-y-4">
          <input type="hidden" name="projectId" value={id} />
          <input type="hidden" name="currency" value={fin?.currency ?? "EUR"} />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="financingStatus">Finanzierungsstatus</label>
              <select id="financingStatus" name="financingStatus" className="input" defaultValue={fin?.financingStatus ?? "open"}>
                {Object.entries(FINANCING_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="budgetTotal">Exaktes Budget ({fin?.currency ?? "EUR"})</label>
              <input
                id="budgetTotal"
                name="budgetTotal"
                inputMode="numeric"
                className="input tabular-nums"
                placeholder="leer = nicht angegeben"
                defaultValue={fin?.budgetTotal != null ? fin.budgetTotal.toLocaleString("de-DE") : ""}
              />
            </div>
          </div>
          <button className="btn-primary">Speichern</button>
        </ActionForm>
      </section>
      <aside className="card space-y-3 text-sm text-muted">
        <h2 className="text-lg text-text">So sind diese Daten geschützt</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>Nur Personen mit Finanzrecht sehen diesen Bereich – auch Firmen-Admins nicht automatisch.</li>
          <li>Das exakte Budget ist verschlüsselt gespeichert (AES-256-GCM).</li>
          <li>Jeder Aufruf dieser Seite wird im Audit-Log festgehalten.</li>
          <li>Anbieter erhalten Finanzdaten nie automatisch, nur wenn du sie bei einer Anfrage ausdrücklich freigibst.</li>
        </ul>
        <p className="text-xs">Aktueller Status: {labelOf(FINANCING_STATUS, fin?.financingStatus)}</p>
      </aside>
    </div>
  );
}
