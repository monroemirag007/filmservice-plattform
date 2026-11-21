import Link from "next/link";
import { notFound } from "next/navigation";
import { getAppContext } from "@/lib/session";
import { withRequestContext } from "@/infra/db/context";
import { getInquiry, INQUIRY_STATUS, markViewed, OUTCOMES } from "@/domain/matching/service";
import { ActionForm } from "@/components/action-form";
import { closeInquiryAction, postMessageAction, respondAction } from "@/actions/inquiries";

export const metadata = { title: "Anfrage" };

const STEPS = ["sent", "viewed", "accepted", "in_contact", "closed"] as const;

export default async function InquiryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sent?: string }> }) {
  const { id } = await params;
  const { sent } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { user } = await getAppContext();
  const i = await withRequestContext({ userId: user.id }, async (tx) => {
    await markViewed(tx, { userId: user.id }, id);
    return getInquiry(tx, { userId: user.id }, id);
  });
  if (!i) notFound();
  const isProvider = i.side === "provider";
  const stepIdx = i.status === "declined" ? -1 : STEPS.indexOf(i.status as (typeof STEPS)[number]);
  const canMessage = !["closed", "declined"].includes(i.status) && (!isProvider || ["accepted", "in_contact"].includes(i.status)) && (isProvider || i.providerHasAccount);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="space-y-2">
        <Link href={isProvider ? "/inquiries" : `/projects/${i.projectId}/inquiries`} className="text-sm text-muted hover:text-text">
          ← {isProvider ? "Posteingang" : "Vermittlungen"}
        </Link>
        <h1 className="text-2xl">{isProvider ? `Anfrage von ${i.snapshot.sender.company}` : `Anfrage an ${i.providerName}`}</h1>
        {!isProvider && <p className="text-sm text-muted">Projekt: {i.projectTitle}</p>}
        {sent && <p className="notice">Anfrage gesendet. {i.providerHasAccount ? "Der Anbieter antwortet hier." : "Die Antwort kommt per E-Mail direkt an dich."}</p>}
      </header>

      <ol className="flex flex-wrap gap-2 text-xs" aria-label="Status">
        {i.status === "declined" ? (
          <li className="rounded-full border border-danger/50 px-3 py-1 text-danger">Abgelehnt</li>
        ) : (
          STEPS.map((s, idx) => (
            <li key={s} className={`rounded-full border px-3 py-1 ${idx <= stepIdx ? "border-accent/60 text-accent" : "border-line text-muted"}`}>
              {INQUIRY_STATUS[s]}{s === "closed" && i.outcome ? `: ${OUTCOMES[i.outcome]}` : ""}
            </li>
          ))
        )}
      </ol>

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="card space-y-3 lg:col-span-2">
          <h2 className="text-lg">{isProvider ? "Freigegebene Angaben" : "Was der Anbieter sieht"}</h2>
          <p className="text-sm"><span className="text-text">{i.snapshot.sender.name}</span> <span className="text-muted">({i.snapshot.sender.company})</span></p>
          <dl className="space-y-2 text-sm">
            {i.snapshot.fields.map((f) => (
              <div key={f.key}><dt className="text-xs text-muted">{f.label}</dt><dd className="break-words">{f.value}</dd></div>
            ))}
            {i.snapshot.sender.email && <div><dt className="text-xs text-muted">Kontakt</dt><dd className="break-all select-all">{i.snapshot.sender.email}</dd></div>}
          </dl>
          <p className="border-t border-line pt-3 text-sm whitespace-pre-line">{i.message}</p>
          <p className="text-xs text-muted">Gesendet am {i.sentAt?.toLocaleDateString("de-DE")}. Freigegebene Angaben sind unveränderlich.</p>
        </section>

        <div className="space-y-6 lg:col-span-3">
          {isProvider && ["sent", "viewed"].includes(i.status) && (
            <section className="card space-y-3">
              <h2 className="text-lg">Antworten</h2>
              <ActionForm action={respondAction} className="space-y-3">
                <input type="hidden" name="inquiryId" value={i.id} />
                <textarea name="message" className="input min-h-24" maxLength={3000} placeholder="Kurze Antwort, z. B. Rückfragen oder nächster Schritt" />
                <div className="flex flex-wrap gap-2">
                  <button name="decision" value="accepted" className="btn-primary">Annehmen</button>
                  <button name="decision" value="declined" className="btn-ghost">Ablehnen</button>
                </div>
              </ActionForm>
            </section>
          )}

          <section className="card space-y-3">
            <h2 className="text-lg">Nachrichten</h2>
            {i.messages.length ? (
              <ul className="space-y-3">
                {i.messages.map((m) => (
                  <li key={m.id} className={`rounded-lg border p-3 text-sm ${m.authorId === user.id ? "border-accent/40 bg-accent/5" : "border-line"}`}>
                    <p className="text-xs text-muted">{m.authorId === user.id ? "Du" : m.author} · {m.createdAt.toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}</p>
                    <p className="mt-1 whitespace-pre-line">{m.body}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">
                {!isProvider && !i.providerHasAccount ? "Dieser Anbieter antwortet per E-Mail direkt an dich." : "Noch keine Nachrichten."}
              </p>
            )}
            {canMessage && (
              <ActionForm action={postMessageAction} className="space-y-2" resetOnSuccess>
                <input type="hidden" name="inquiryId" value={i.id} />
                <textarea name="body" className="input min-h-20" maxLength={3000} placeholder="Nachricht schreiben" required />
                <button className="btn-ghost">Senden</button>
              </ActionForm>
            )}
          </section>

          {!isProvider && i.canManage && i.status !== "closed" && (
            <section className="card space-y-3">
              <h2 className="text-lg">Vermittlung abschließen</h2>
              <ActionForm action={closeInquiryAction} className="grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="inquiryId" value={i.id} />
                <div>
                  <label className="label" htmlFor="outcome">Ergebnis</label>
                  <select id="outcome" name="outcome" className="input" defaultValue="won">
                    {Object.entries(OUTCOMES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="rating">Zufriedenheit (optional)</label>
                  <select id="rating" name="rating" className="input" defaultValue="">
                    <option value="">–</option>
                    {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)}</option>)}
                  </select>
                </div>
                <textarea name="comment" className="input min-h-16 sm:col-span-2" maxLength={1000} placeholder="Rückmeldung (nur intern, hilft uns bei der Qualität des Netzwerks)" />
                <button className="btn-primary sm:col-span-2 sm:justify-self-start">Abschließen</button>
              </ActionForm>
            </section>
          )}
          {i.status === "closed" && i.customerFeedback && !isProvider && (
            <p className="text-xs text-muted">Deine Rückmeldung: {i.customerFeedback.rating ? "★".repeat(i.customerFeedback.rating) : ""} {i.customerFeedback.comment}</p>
          )}
        </div>
      </div>
    </div>
  );
}
