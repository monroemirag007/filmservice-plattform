"use client";
import { useActionState } from "react";
import { PHASE_KEYS, PHASE_LABELS, type PhaseKey } from "@/domain/projects/catalog";

type ActionFn = (s: { error?: string; ok?: string } | undefined, f: FormData) => Promise<{ error?: string; ok?: string } | undefined>;

/** Phasenleiste; die Projektleitung kann per Klick wechseln (mit Verlauf). */
export function PhaseBar({ projectId, current, canManage, action }: { projectId: string; current: PhaseKey | null; canManage: boolean; action: ActionFn }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const idx = current ? PHASE_KEYS.indexOf(current) : -1;
  return (
    <div className="space-y-3">
      <form action={formAction}>
        <input type="hidden" name="projectId" value={projectId} />
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-6">
          {PHASE_KEYS.map((k, i) => {
            const cls = i === idx ? "border-accent bg-accent/15 text-text" : i < idx ? "border-accent/40 text-muted" : "border-line text-muted";
            const inner = (
              <>
                <span className="block font-display text-xs text-accent">{String(i + 1).padStart(2, "0")}</span>
                <span className="mt-1 block text-sm">{PHASE_LABELS[k]}</span>
              </>
            );
            return (
              <li key={k}>
                {canManage && i !== idx ? (
                  <button name="phase" value={k} disabled={pending} title={`Phase wechseln zu ${PHASE_LABELS[k]}`} className={`w-full rounded-lg border px-3 py-2.5 text-left transition hover:border-accent/70 hover:text-text ${cls}`}>
                    {inner}
                  </button>
                ) : (
                  <div aria-current={i === idx ? "step" : undefined} className={`rounded-lg border px-3 py-2.5 ${cls}`}>{inner}</div>
                )}
              </li>
            );
          })}
        </ol>
      </form>
      {state?.error && <p className="error">{state.error}</p>}
      {canManage && <p className="text-xs text-muted">Klicke auf eine Phase, um das Projekt dorthin zu verschieben. Jeder Wechsel wird im Verlauf festgehalten.</p>}
    </div>
  );
}

export function StatusControl({ projectId, status, action }: { projectId: string; status: string; action: ActionFn }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const options: [string, string][] = [
    ["active", "Aktiv"],
    ["on_hold", "Pausieren"],
    ["completed", "Abschließen"],
  ];
  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="projectId" value={projectId} />
      <div className="flex flex-wrap gap-2">
        {options
          .filter(([k]) => k !== status)
          .map(([k, label]) => (
            <button key={k} name="status" value={k} disabled={pending} className="btn-ghost px-3 py-1.5">
              {k === "active" ? "Wieder aktivieren" : label}
            </button>
          ))}
      </div>
      {state?.error && <p className="error">{state.error}</p>}
    </form>
  );
}
