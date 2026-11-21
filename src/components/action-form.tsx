"use client";
import { startTransition, useActionState, useEffect, useRef } from "react";

type ActionFn = (s: { error?: string; ok?: string } | undefined, f: FormData) => Promise<{ error?: string; ok?: string } | undefined>;

/**
 * Formular mit Server Action und eingeblendeter Erfolgs-/Fehlermeldung.
 * Anders als <form action> setzt es die Eingaben bei einem Fehler NICHT zurück
 * (sonst wären z. B. gesetzte Haken nach "fehlt noch ein Kriterium" verloren);
 * geleert wird nur nach Erfolg und nur, wenn resetOnSuccess gesetzt ist.
 */
export function ActionForm({
  action,
  className,
  children,
  resetOnSuccess = false,
}: {
  action: ActionFn;
  className?: string;
  children: React.ReactNode;
  resetOnSuccess?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (resetOnSuccess && state?.ok && !state.error) ref.current?.reset();
  }, [state, resetOnSuccess]);
  return (
    <form
      ref={ref}
      className={className}
      aria-busy={pending}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        // Name/Wert des geklickten Knopfs mitsenden (z. B. decision=accept)
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        if (submitter?.name) data.set(submitter.name, submitter.value);
        startTransition(() => formAction(data));
      }}
    >
      {children}
      {state?.error && <p className="error mt-2 w-full basis-full" role="alert">{state.error}</p>}
      {state?.ok && <p className="notice mt-2 w-full basis-full" role="status">{state.ok}</p>}
    </form>
  );
}
