"use client";
import { useActionState, useState } from "react";
import { sendInquiryAction } from "@/actions/inquiries";

type Field = { key: string; label: string; value: string | null; default: boolean; always: boolean };

/**
 * Freigabedialog: jede Angabe einzeln wählbar, mit Live-Vorschau dessen, was der Anbieter erhält.
 * Budgetspanne, Titel und Beschreibung sind standardmäßig aus; exakte Finanzdaten sind nicht wählbar.
 */
export function ShareDialog({
  projectId,
  requirementId,
  providerId,
  providerName,
  viaEmail,
  sender,
  fields,
}: {
  projectId: string;
  requirementId: string;
  providerId: string;
  providerName: string;
  viaEmail: boolean;
  sender: { name: string; company: string };
  fields: Field[];
}) {
  const [state, action, pending] = useActionState(sendInquiryAction, undefined);
  // Leere Felder (z. B. kein Zeitraum erfasst) sind nie angehakt – es gäbe nichts zu teilen
  const [on, setOn] = useState<Record<string, boolean>>(Object.fromEntries(fields.map((f) => [f.key, Boolean(f.value) && (f.default || f.always)])));
  const [message, setMessage] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const visible = fields.filter((f) => on[f.key] && f.value && f.key !== "contact_email");

  return (
    <form action={action} className="grid gap-6 lg:grid-cols-2">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="requirementId" value={requirementId} />
      <input type="hidden" name="providerId" value={providerId} />

      <section className="card space-y-4">
        <div>
          <h3 className="text-lg">Was teilst du?</h3>
          <p className="mt-1 text-sm text-muted">Nur angehakte Angaben werden übermittelt. Exakte Finanzdaten sind nie dabei.</p>
        </div>
        <ul className="divide-y divide-line">
          {fields.map((f) => (
            <li key={f.key} className="py-2.5">
              <label className={`flex items-start gap-3 ${f.value ? "" : "opacity-50"}`}>
                <input
                  type="checkbox"
                  name={`share_${f.key}`}
                  checked={Boolean(on[f.key])}
                  disabled={f.always || !f.value}
                  onChange={(e) => setOn({ ...on, [f.key]: e.target.checked })}
                  className="mt-1 h-4 w-4 accent-[var(--color-accent)]"
                />
                {f.always && <input type="hidden" name={`share_${f.key}`} value="on" />}
                <span className="min-w-0">
                  <span className="block text-sm">
                    {f.label}
                    {f.always && <span className="text-xs text-muted"> · immer dabei</span>}
                    {f.key === "budget_band" && <span className="text-xs text-warn"> · vertraulich</span>}
                  </span>
                  <span className="block text-xs break-words text-muted">{f.value ?? "nicht erfasst"}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        <div>
          <label className="label" htmlFor="message">Deine Nachricht *</label>
          <textarea id="message" name="message" className="input min-h-32" maxLength={3000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Worum geht es, bis wann brauchst du ein Angebot, was ist dir wichtig?" />
        </div>
      </section>

      <section className="space-y-4">
        <div className="card space-y-3 border-accent/40">
          <p className="eyebrow">So sieht {providerName} deine Anfrage</p>
          <p className="text-sm">
            <span className="text-text">{sender.name}</span> <span className="text-muted">({sender.company})</span> fragt an.
          </p>
          <dl className="space-y-2 text-sm">
            {visible.map((f) => (
              <div key={f.key}>
                <dt className="text-xs text-muted">{f.label}</dt>
                <dd className="break-words">{f.value}</dd>
              </div>
            ))}
            {on.contact_email && <div><dt className="text-xs text-muted">Kontakt</dt><dd>{fields.find((f) => f.key === "contact_email")?.value}</dd></div>}
          </dl>
          {message.trim() && <p className="border-t border-line pt-3 text-sm whitespace-pre-line">{message}</p>}
          <p className="border-t border-line pt-3 text-xs text-muted">
            {viaEmail
              ? `${providerName} hat noch kein Konto. Die Anfrage geht per E-Mail an die hinterlegte Kontaktadresse; die Antwort kommt direkt an dich.`
              : `${providerName} erhält die Anfrage im Posteingang auf Cinematic Sense und per E-Mail-Hinweis.`}
          </p>
        </div>
        {state?.error && <p className="error" role="alert">{state.error}</p>}
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="confirmed" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-1 h-4 w-4 accent-[var(--color-accent)]" />
          <span>Ich gebe genau diese Angaben an {providerName} frei. Nach dem Senden lassen sie sich nicht mehr ändern.</span>
        </label>
        <button className="btn-primary w-full" disabled={pending || !confirmed || message.trim().length < 10}>
          {pending ? "Wird gesendet …" : "Anfrage senden"}
        </button>
      </section>
    </form>
  );
}
