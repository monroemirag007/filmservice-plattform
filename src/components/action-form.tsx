"use client";
import { useActionState } from "react";

type ActionFn = (s: { error?: string; ok?: string } | undefined, f: FormData) => Promise<{ error?: string; ok?: string } | undefined>;

/** Formular mit Server Action und eingeblendeter Erfolgs-/Fehlermeldung. */
export function ActionForm({ action, className, children }: { action: ActionFn; className?: string; children: React.ReactNode }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className={className} aria-busy={pending}>
      {children}
      {state?.error && <p className="error mt-2 w-full basis-full" role="alert">{state.error}</p>}
      {state?.ok && <p className="notice mt-2 w-full basis-full" role="status">{state.ok}</p>}
    </form>
  );
}
