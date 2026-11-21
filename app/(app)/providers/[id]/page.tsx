import Link from "next/link";
import { notFound } from "next/navigation";
import { getAppContext } from "@/lib/session";
import { withRequestContext } from "@/infra/db/context";
import { getProvider } from "@/domain/providers/service";
import { PROJECT_TYPES, countryName } from "@/domain/projects/catalog";
import { VERIFICATION_CRITERIA } from "@/domain/providers/verification";
import { PartnerBadge, SourceLine, VerificationBadge } from "@/components/providers/badges";

export default async function ProviderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { user } = await getAppContext();
  const p = await withRequestContext({ userId: user.id }, (tx) => getProvider(tx, id));
  if (!p) notFound();

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="space-y-2">
        <Link href="/providers" className="text-sm text-muted hover:text-text">← Anbieter</Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl">{p.displayName}</h1>
          {p.isPartner && <PartnerBadge />}
          <VerificationBadge status={p.verificationStatus} />
        </div>
        <SourceLine name={p.source.name} updatedAt={p.sourceUpdatedAt} />
      </header>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {p.description && (
            <section className="card">
              <p className="text-sm whitespace-pre-line">{p.description}</p>
            </section>
          )}
          <section className="card space-y-3">
            <h2 className="text-lg">Leistungen</h2>
            <ul className="divide-y divide-line">
              {p.services.map((s) => (
                <li key={s.categoryId} className="py-2.5">
                  <Link href={`/providers?category=${s.key}`} className="text-sm text-text hover:text-accent">{s.name}</Link>
                  {(s.note || s.projectTypes.length > 0) && (
                    <p className="text-xs text-muted">
                      {[s.note, s.projectTypes.map((t) => PROJECT_TYPES[t as keyof typeof PROJECT_TYPES]).join(", ")].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>
          {p.qualifications.length > 0 && (
            <section className="card space-y-3">
              <h2 className="text-lg">Qualifikationen</h2>
              <ul className="space-y-2 text-sm">
                {p.qualifications.map((q) => (
                  <li key={q.id}>
                    {q.title}
                    <span className="text-muted">
                      {q.issuer ? ` · ${q.issuer}` : ""}
                      {q.validUntil ? ` · gültig bis ${new Date(`${q.validUntil}T00:00:00`).toLocaleDateString("de-DE")}` : ""}
                    </span>
                    {q.evidenceUrl && <a href={q.evidenceUrl} target="_blank" rel="noopener noreferrer" className="ml-2 text-xs text-accent hover:underline">Nachweis</a>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="space-y-6">
          <section className="card space-y-3 text-sm">
            <h2 className="text-lg">Kontakt</h2>
            {p.website && <p><a href={p.website} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">{p.website.replace(/^https?:\/\//, "")}</a></p>}
            {p.contactEmail && <p className="break-all select-all">{p.contactEmail}</p>}
            {p.contactPhone && <p className="select-all">{p.contactPhone}</p>}
            {p.contactFormUrl && <p><a href={p.contactFormUrl} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">Kontaktformular</a></p>}
            <p className="border-t border-line pt-3 text-xs text-muted">Vermittelte Anfragen mit Freigabe deiner Projektdaten kommen in Phase 6.</p>
          </section>
          <section className="card space-y-2 text-sm">
            <h2 className="text-lg">Tätig in</h2>
            <ul className="space-y-1">
              {p.regions.map((r) => (
                <li key={r.id}>{countryName(r.countryCode)}{r.region ? `, ${r.region}` : ""}{r.remotePossible ? <span className="text-muted"> · auch remote</span> : null}</li>
              ))}
            </ul>
          </section>
          <section className="card space-y-2 text-xs text-muted">
            <h2 className="text-lg text-text">Herkunft der Angaben</h2>
            <p>{p.source.originDescription}</p>
            <p>Nutzung: {p.source.usageRights}</p>
            {p.verificationStatus === "verified" && (
              <>
                <p className="pt-2 text-ok">Geprüft am {p.verifiedAt?.toLocaleDateString("de-DE")} nach allen fünf Kriterien:</p>
                <ul className="list-disc pl-4">{VERIFICATION_CRITERIA.map((c) => <li key={c.key}>{c.label}</li>)}</ul>
              </>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
