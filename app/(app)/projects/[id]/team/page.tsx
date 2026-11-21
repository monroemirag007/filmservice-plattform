import { withRequestContext } from "@/infra/db/context";
import { listAddableMembers, listProjectMembers } from "@/domain/projects/service";
import { PROJECT_ROLES } from "@/domain/projects/catalog";
import { ActionForm } from "@/components/action-form";
import { addMemberAction, removeMemberAction, updateMemberAction } from "../../actions";
import { loadProject } from "../load";

export const metadata = { title: "Projektteam" };

function RoleSelect({ value, id }: { value?: string; id?: string }) {
  return (
    <select id={id} name="role" defaultValue={value ?? "viewer"} className="input w-auto py-1.5" aria-label="Rolle im Projekt">
      {Object.entries(PROJECT_ROLES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
    </select>
  );
}

export default async function ProjectTeamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, project: p } = await loadProject(id);
  const [members, addable] = await withRequestContext({ userId: user.id }, async (tx) => [
    await listProjectMembers(tx, id),
    p.access.canManage ? await listAddableMembers(tx, p.companyId, id) : [],
  ] as const);
  const canGrant = p.access.canViewFinancials;

  return (
    <div className="space-y-6">
      <section className="card space-y-4">
        <div>
          <h2 className="text-lg">Projektteam</h2>
          <p className="mt-1 text-sm text-muted">
            Projektleitung verwaltet Team, Phase und Status · Bearbeitung pflegt Projektdaten · Lesezugriff sieht das Projekt.
            Das <span className="text-accent">Finanzrecht</span> ist davon unabhängig und kann nur von Personen vergeben werden, die es selbst haben.
          </p>
        </div>
        <ul className="divide-y divide-line">
          {members.map((m) => (
            <li key={m.userId} className="py-3">
              {p.access.canManage ? (
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-48 flex-1">
                    <div className="text-sm">{m.name}{m.userId === user.id && <span className="text-muted"> (du)</span>}</div>
                    <div className="text-xs text-muted">{m.email}</div>
                  </div>
                  <ActionForm action={updateMemberAction} className="flex flex-wrap items-center gap-3">
                    <input type="hidden" name="projectId" value={id} />
                    <input type="hidden" name="userId" value={m.userId} />
                    <RoleSelect value={m.role} />
                    <label className={`flex items-center gap-2 text-sm ${canGrant ? "" : "opacity-50"}`}>
                      <input type="checkbox" name="canViewFinancials" defaultChecked={m.canViewFinancials} disabled={!canGrant} className="accent-[var(--color-accent)]" />
                      Finanzrecht
                    </label>
                    {!canGrant && m.canViewFinancials && <input type="hidden" name="canViewFinancials" value="on" />}
                    <button className="btn-ghost px-3 py-1.5">Speichern</button>
                  </ActionForm>
                  <ActionForm action={removeMemberAction}>
                    <input type="hidden" name="projectId" value={id} />
                    <input type="hidden" name="userId" value={m.userId} />
                    <button className="text-xs text-muted hover:text-danger">Entfernen</button>
                  </ActionForm>
                </div>
              ) : (
                <div className="flex justify-between gap-3">
                  <div>
                    <div className="text-sm">{m.name}</div>
                    <div className="text-xs text-muted">{m.email}</div>
                  </div>
                  <div className="text-right text-xs text-muted">
                    {PROJECT_ROLES[m.role]}{m.canViewFinancials && <span className="block text-accent">Finanzrecht</span>}
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      {p.access.canManage && (
        <section className="card space-y-4">
          <h2 className="text-lg">Person hinzufügen</h2>
          {addable.length ? (
            <ActionForm action={addMemberAction} className="flex flex-wrap items-center gap-3">
              <input type="hidden" name="projectId" value={id} />
              <select name="userId" className="input min-w-56 flex-1" aria-label="Person" required>
                {addable.map((a) => <option key={a.userId} value={a.userId}>{a.name} ({a.email})</option>)}
              </select>
              <RoleSelect />
              <label className={`flex items-center gap-2 text-sm ${canGrant ? "" : "opacity-50"}`}>
                <input type="checkbox" name="canViewFinancials" disabled={!canGrant} className="accent-[var(--color-accent)]" />
                Finanzrecht
              </label>
              <button className="btn-primary">Hinzufügen</button>
            </ActionForm>
          ) : (
            <p className="text-sm text-muted">Alle Mitglieder der Firma sind bereits im Projekt. Neue Personen lädst du unter „Unternehmen &amp; Team“ ein.</p>
          )}
        </section>
      )}
    </div>
  );
}
