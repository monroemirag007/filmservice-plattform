"use client";
import { useActionState } from "react";
import { inviteMemberAction } from "../../actions";
import { companyRoleLabel } from "@/domain/access/policies";

export function InviteForm({ canInviteAdmin }: { canInviteAdmin: boolean }) {
  const [state, action, pending] = useActionState(inviteMemberAction, undefined);
  return (
    <form action={action} className="space-y-3">
      {state?.error && <p className="error">{state.error}</p>}
      {state?.ok && <p className="notice">{state.ok}</p>}
      <div className="flex flex-col gap-3 sm:flex-row">
        <input className="input flex-1" name="email" type="email" placeholder="name@firma.de" required />
        <select name="role" className="input sm:w-48" defaultValue="member">
          <option value="member">{companyRoleLabel.member}</option>
          {canInviteAdmin && <option value="admin">{companyRoleLabel.admin}</option>}
        </select>
        <button className="btn-primary" disabled={pending}>Einladen</button>
      </div>
    </form>
  );
}
