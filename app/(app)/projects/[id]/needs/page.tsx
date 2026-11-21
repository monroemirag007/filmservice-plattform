import Link from "next/link";
import { asc } from "drizzle-orm";
import { withRequestContext } from "@/infra/db/context";
import { serviceCategories } from "@/infra/db/schema";
import { getNeeds, REQUIREMENT_STATUS, type RequirementRow } from "@/domain/needs/service";
import { listProjectMembers } from "@/domain/projects/service";
import { describeConditions } from "@/domain/needs/describe";
import { PHASE_LABELS } from "@/domain/projects/catalog";
import { ActionForm } from "@/components/action-form";
import { SuggestionCard } from "@/components/needs/suggestion-card";
import { createRequirementAction, deleteRequirementAction, setRequirementStatusAction } from "@/actions/needs";
import { loadProject } from "../load";

export const metadata = { title: "Anforderungen" };

const fmt = (d: string | null) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString("de-DE") : null);
const overdue = (d: string | null) => d !== null && d < new Date().toISOString().slice(0, 10);

function RequirementItem({ r, projectId, canEdit }: { r: RequirementRow; projectId: string; canEdit: boolean }) {
  const next: [string, string][] =
    r.status === "open" ? [["in_progress", "Beginnen"], ["done", "Erledigt"]]
    : r.status === "in_progress" ? [["done", "Erledigt"], ["open", "Zurück auf offen"]]
    : r.status === "done" ? [["open", "Wieder öffnen"]]
    : [];
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className={`text-sm ${r.status === "done" ? "text-muted line-through" : "text-text"}`}>{r.title}</p>
        <p className="mt-0.5 text-xs text-muted">
          {[
            r.serviceCategoryName,
            r.kind === "task" ? "Aufgabe" : null,
            r.origin === "rule" ? `Vorschlag (Regel v${r.ruleVersion})` : "manuell",
            r.phaseKey ? PHASE_LABELS[r.phaseKey] : null,
            r.assigneeName ? `zuständig: ${r.assigneeName}` : null,
          ].filter(Boolean).join(" · ")}
        </p>
        {r.dueDate && (
          <p className={`mt-0.5 text-xs ${overdue(r.dueDate) && r.status !== "done" ? "text-danger" : "text-muted"}`}>
            Frist: {fmt(r.dueDate)}{overdue(r.dueDate) && r.status !== "done" ? " (überfällig)" : ""}
          </p>
        )}
        {r.serviceCategoryId && r.status !== "done" && (
          <Link href={`/projects/${projectId}/needs/${r.id}`} className="mt-1 inline-block text-xs text-accent hover:underline">Anbieter finden →</Link>
        )}
      </div>
      {canEdit && (
        <ActionForm action={setRequirementStatusAction} className="flex flex-wrap gap-2">
          <input type="hidden" name="projectId" value={projectId} />
          <input type="hidden" name="requirementId" value={r.id} />
          {next.map(([s, label]) => (
            <button key={s} name="status" value={s} className="btn-ghost px-3 py-1 text-xs">{label}</button>
          ))}
        </ActionForm>
      )}
    </li>
  );
}

export default async function NeedsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await loadProject(id);
  const { needs, categories, members } = await withRequestContext({ userId: user.id }, async (tx) => ({
    needs: (await getNeeds(tx, { userId: user.id }, id))!,
    categories: await tx.select({ id: serviceCategories.id, name: serviceCategories.nameDe }).from(serviceCategories).orderBy(asc(serviceCategories.sortOrder)),
    members: await listProjectMembers(tx, id),
  }));
  const { project, suggestions, requirements } = needs;
  const canEdit = project.access.canEdit;
  const active = requirements.filter((r) => r.status === "open" || r.status === "in_progress");
  const done = requirements.filter((r) => r.status === "done");
  const dismissed = requirements.filter((r) => r.status === "dismissed");

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <section className="card space-y-4 lg:col-span-2">
        <div>
          <h2 className="text-lg">Vorschläge für „{project.phaseKey ? PHASE_LABELS[project.phaseKey] : "–"}“</h2>
          <p className="mt-1 text-sm text-muted">Erkannt aus Phase, Ländern, Drehorten, Budgetspanne, Genres und Auswertung. Übernimm, was du brauchst.</p>
        </div>
        {suggestions.length ? (
          <ul className="space-y-3">
            {suggestions.map((s) => (
              <SuggestionCard key={s.ruleId} need={s} reasons={describeConditions(s.conditions)} projectId={id} canEdit={canEdit} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Für diese Phase gibt es keine weiteren Vorschläge. Alles Erkannte ist übernommen oder ausgeblendet.</p>
        )}
      </section>

      <div className="space-y-6 lg:col-span-3">
        <section className="card space-y-2">
          <h2 className="text-lg">Offen und in Arbeit <span className="font-sans text-sm text-muted">({active.length})</span></h2>
          {active.length ? (
            <ul className="divide-y divide-line">
              {active.map((r) => <RequirementItem key={r.id} r={r} projectId={id} canEdit={canEdit} />)}
            </ul>
          ) : (
            <p className="text-sm text-muted">Noch nichts offen. Übernimm einen Vorschlag oder lege selbst eine Aufgabe an.</p>
          )}
        </section>

        {canEdit && (
          <section className="card space-y-3">
            <h2 className="text-lg">Aufgabe oder Anforderung anlegen</h2>
            <ActionForm action={createRequirementAction} className="grid gap-3 sm:grid-cols-2" resetOnSuccess>
              <input type="hidden" name="projectId" value={id} />
              <div className="sm:col-span-2">
                <label className="label" htmlFor="req-title">Titel *</label>
                <input id="req-title" name="title" className="input" required maxLength={200} placeholder="z. B. Drehplan an Versicherung schicken" />
              </div>
              <div>
                <label className="label" htmlFor="req-kind">Art</label>
                <select id="req-kind" name="kind" className="input" defaultValue="task">
                  <option value="task">Aufgabe (intern)</option>
                  <option value="requirement">Anforderung (externer Service)</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="req-cat">Service (optional)</label>
                <select id="req-cat" name="serviceCategoryId" className="input" defaultValue="">
                  <option value="">–</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="req-due">Frist</label>
                <input id="req-due" name="dueDate" type="date" className="input" />
              </div>
              <div>
                <label className="label" htmlFor="req-assignee">Zuständig</label>
                <select id="req-assignee" name="assigneeUserId" className="input" defaultValue="">
                  <option value="">–</option>
                  {members.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <button className="btn-primary">Anlegen</button>
              </div>
            </ActionForm>
          </section>
        )}

        {done.length > 0 && (
          <details className="card">
            <summary className="cursor-pointer text-lg">Erledigt <span className="text-sm text-muted">({done.length})</span></summary>
            <ul className="mt-2 divide-y divide-line">
              {done.map((r) => <RequirementItem key={r.id} r={r} projectId={id} canEdit={canEdit} />)}
            </ul>
          </details>
        )}
        {dismissed.length > 0 && (
          <details className="card">
            <summary className="cursor-pointer text-lg">Ausgeblendete Vorschläge <span className="text-sm text-muted">({dismissed.length})</span></summary>
            <ul className="mt-2 divide-y divide-line">
              {dismissed.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="text-muted">{r.title} · {r.serviceCategoryName}</span>
                  {canEdit && (
                    <ActionForm action={deleteRequirementAction}>
                      <input type="hidden" name="projectId" value={id} />
                      <input type="hidden" name="requirementId" value={r.id} />
                      <button className="text-xs text-accent hover:underline">Wieder vorschlagen</button>
                    </ActionForm>
                  )}
                </li>
              ))}
            </ul>
          </details>
        )}
        <p className="text-xs text-muted">Status: {Object.values(REQUIREMENT_STATUS).join(" → ")}</p>
      </div>
    </div>
  );
}
