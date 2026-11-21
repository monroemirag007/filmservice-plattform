import Link from "next/link";
import { notFound } from "next/navigation";
import { withRequestContext } from "@/infra/db/context";
import { findCandidates, INQUIRY_STATUS } from "@/domain/matching/service";
import { DomainError } from "@/domain/shared/errors";
import { ActionForm } from "@/components/action-form";
import { PartnerBadge, SourceLine, VerificationBadge } from "@/components/providers/badges";
import { shortlistAction } from "@/actions/inquiries";
import { countryName } from "@/domain/projects/catalog";
import { loadProject } from "../../load";

export const metadata = { title: "Anbieter finden" };

export default async function MatchPage({ params }: { params: Promise<{ id: string; reqId: string }> }) {
  const { id, reqId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(reqId)) notFound();
  const { user, project } = await loadProject(id);
  const result = await withRequestContext({ userId: user.id }, (tx) => findCandidates(tx, { userId: user.id }, id, reqId)).catch((e) => {
    if (e instanceof DomainError) notFound();
    throw e;
  });
  const { requirement, candidates, needsCategory } = result;

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <Link href={`/projects/${id}/needs`} className="text-sm text-muted hover:text-text">← Anforderungen</Link>
        <h2 className="text-xl">Anbieter für: {requirement.categoryName ?? requirement.title}</h2>
        {requirement.categoryName && requirement.title !== requirement.categoryName && <p className="text-sm text-muted">{requirement.title}</p>}
        <p className="max-w-3xl text-xs text-muted">
          Sortiert nach Passung (0–100): Region 40 · Verifizierung 25 · Spezialisierung auf die Projektart 15 · genaue Leistung 10 · aktuelle Angaben 10.
          Partner werden gekennzeichnet, aber nicht bevorzugt. Dein Budget fließt nie in die Auswahl ein.
        </p>
      </header>

      {needsCategory ? (
        <p className="card text-sm text-muted">Dieser Anforderung ist noch kein Service zugeordnet. Lege sie mit einem Service an, dann finden wir passende Anbieter.</p>
      ) : candidates.length === 0 ? (
        <div className="card space-y-2 text-sm text-muted">
          <p>Für diese Leistung gibt es in deinen Projektländern noch keine Anbieter im Netzwerk.</p>
          <Link href={`/providers?category=${requirement.categoryKey}`} className="text-accent hover:underline">Alle Anbieter dieser Leistung ansehen</Link>
        </div>
      ) : (
        <ol className="space-y-4">
          {candidates.map((c, i) => (
            <li key={c.provider.id} className="card grid gap-4 md:grid-cols-[1fr_12rem]">
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-xs text-accent">{String(i + 1).padStart(2, "0")}</span>
                  <Link href={`/providers/${c.provider.id}`} className="font-semibold text-text hover:text-accent">{c.provider.displayName}</Link>
                  {c.provider.isPartner && <PartnerBadge />}
                  <VerificationBadge status={c.provider.verificationStatus} />
                </div>
                <ul className="flex flex-wrap gap-1.5">
                  {c.reasons.map((r) => <li key={r} className="rounded-md bg-surface-2 px-2 py-0.5 text-xs">{r}</li>)}
                </ul>
                <p className="text-xs text-muted">
                  {[...new Set(c.provider.regions.map((r) => countryName(r.countryCode)))].join(", ")}
                  {c.provider.companyId ? " · antwortet auf der Plattform" : c.provider.contactEmail ? " · Anfrage per E-Mail" : " · kein Kontaktweg hinterlegt"}
                </p>
                <SourceLine name={c.provider.source.name} updatedAt={c.provider.sourceUpdatedAt} />
              </div>
              <div className="flex flex-col gap-3">
                <div>
                  <div className="flex items-baseline justify-between text-xs text-muted"><span>Passung</span><span className="font-display text-lg text-text tabular-nums">{c.score}</span></div>
                  <div className="mt-1 h-1.5 rounded-full bg-surface-2"><div className="h-full rounded-full bg-accent" style={{ width: `${c.score}%` }} /></div>
                </div>
                {c.inquiry ? (
                  <Link href={`/inquiries/${c.inquiry.id}`} className="btn-ghost">Anfrage: {INQUIRY_STATUS[c.inquiry.status as keyof typeof INQUIRY_STATUS]}</Link>
                ) : project.access.canManage && c.reachable ? (
                  <Link href={`/projects/${id}/needs/${reqId}/inquire/${c.provider.id}`} className="btn-primary">Anfrage vorbereiten</Link>
                ) : null}
                {project.access.canEdit && !c.inquiry && (
                  <ActionForm action={shortlistAction}>
                    <input type="hidden" name="projectId" value={id} />
                    <input type="hidden" name="requirementId" value={reqId} />
                    <input type="hidden" name="providerId" value={c.provider.id} />
                    <button className="w-full text-xs text-muted hover:text-accent">{c.shortlisted ? "★ Auf der Merkliste" : "☆ Merken"}</button>
                  </ActionForm>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
