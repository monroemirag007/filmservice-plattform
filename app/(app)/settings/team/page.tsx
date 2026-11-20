import { getAppContext } from "@/lib/session";
import { withRequestContext } from "@/infra/db/context";
import { listMembers, listOpenInvitations } from "@/domain/companies/service";
import { canChangeMember, canManageMembers, companyRoleLabel } from "@/domain/access/policies";
import { changeRoleAction, removeMemberAction, revokeInvitationAction } from "../../actions";
import { InviteForm } from "./invite-form";

export const metadata = { title: "Unternehmen & Team" };

export default async function TeamPage() {
  const { user, activeCompany } = await getAppContext();
  const company = activeCompany!;
  const manage = canManageMembers(company.role);
  const [members, invitations] = await withRequestContext({ userId: user.id }, async (tx) => [
    await listMembers(tx, company.id),
    manage ? await listOpenInvitations(tx, company.id) : [],
  ] as const);

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <header>
        <p className="text-sm text-muted">Unternehmen</p>
        <h1 className="text-2xl font-semibold">{company.name}</h1>
      </header>

      <section className="card space-y-4">
        <h2 className="font-semibold">Team</h2>
        <ul className="divide-y divide-line">
          {members.map((m) => (
            <li key={m.userId} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <div className="text-sm">{m.name}{m.userId === user.id && <span className="text-muted"> (du)</span>}</div>
                <div className="text-xs text-muted">{m.email}</div>
              </div>
              <div className="flex items-center gap-2">
                {canChangeMember(company.role, m.role) && m.userId !== user.id ? (
                  <>
                    <form action={changeRoleAction} className="flex items-center gap-2">
                      <input type="hidden" name="userId" value={m.userId} />
                      <select name="role" defaultValue={m.role} className="input w-auto py-1">
                        {company.role === "owner" && <option value="admin">{companyRoleLabel.admin}</option>}
                        <option value="member">{companyRoleLabel.member}</option>
                      </select>
                      <button className="btn-ghost px-3 py-1">Ändern</button>
                    </form>
                    <form action={removeMemberAction}>
                      <input type="hidden" name="userId" value={m.userId} />
                      <button className="btn-danger px-3 py-1">Entfernen</button>
                    </form>
                  </>
                ) : (
                  <span className="rounded-full border border-line px-2.5 py-0.5 text-xs text-muted">{companyRoleLabel[m.role]}</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {manage && (
        <section className="card space-y-4">
          <h2 className="font-semibold">Person einladen</h2>
          <InviteForm canInviteAdmin={company.role === "owner"} />
          {invitations.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm text-muted">Offene Einladungen</h3>
              <ul className="divide-y divide-line">
                {invitations.map((i) => (
                  <li key={i.id} className="flex items-center justify-between py-2 text-sm">
                    <span>
                      {i.email} · {companyRoleLabel[i.role]}{" "}
                      <span className="text-xs text-muted">bis {i.expiresAt.toLocaleDateString("de-DE")}</span>
                    </span>
                    <form action={revokeInvitationAction}>
                      <input type="hidden" name="invitationId" value={i.id} />
                      <button className="text-xs text-muted hover:text-danger">Zurückziehen</button>
                    </form>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
