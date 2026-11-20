"use client";
import { useActionState } from "react";
import { acceptInvitationAction } from "../../(setup)/actions";

export function AcceptInvitation({ token }: { token: string }) {
  const [state, action, pending] = useActionState(acceptInvitationAction, undefined);
  return (
    <form action={action} className="space-y-3">
      {state?.error && <p className="error">{state.error}</p>}
      <input type="hidden" name="token" value={token} />
      <button className="btn-primary w-full" disabled={pending}>Einladung annehmen</button>
    </form>
  );
}
