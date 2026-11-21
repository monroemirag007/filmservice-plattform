import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { withRequestContext } from "@/infra/db/context";
import { companies, users } from "@/infra/db/schema";
import { findCandidates } from "@/domain/matching/service";
import { fieldValue, SHARE_FIELDS } from "@/domain/matching/share";
import { DomainError } from "@/domain/shared/errors";
import { ShareDialog } from "@/components/matching/share-dialog";
import { loadProject } from "../../../../load";

export const metadata = { title: "Anfrage vorbereiten" };

export default async function InquirePage({ params }: { params: Promise<{ id: string; reqId: string; providerId: string }> }) {
  const { id, reqId, providerId } = await params;
  if (![reqId, providerId].every((x) => /^[0-9a-f-]{36}$/i.test(x))) notFound();
  const { user, project } = await loadProject(id);
  if (!project.access.canManage) redirect(`/projects/${id}/needs/${reqId}`);

  const data = await withRequestContext({ userId: user.id }, async (tx) => {
    const found = await findCandidates(tx, { userId: user.id }, id, reqId);
    const [me] = await tx.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, user.id));
    const [company] = await tx.select({ name: companies.name }).from(companies).where(eq(companies.id, project.companyId));
    return { found, me: me!, company: company! };
  }).catch((e) => {
    if (e instanceof DomainError) notFound();
    throw e;
  });
  const c = data.found.candidates.find((x) => x.provider.id === providerId);
  if (!c) notFound();
  if (c.inquiry && c.inquiry.status !== "closed") redirect(`/inquiries/${c.inquiry.id}`);

  const fields = SHARE_FIELDS.map((f) => ({
    key: f.key,
    label: f.label,
    default: f.default,
    always: "always" in f && f.always === true,
    value: fieldValue(f.key, project, data.found.requirement, data.me.email),
  }));

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <Link href={`/projects/${id}/needs/${reqId}`} className="text-sm text-muted hover:text-text">← Anbieter für {data.found.requirement.categoryName}</Link>
        <h2 className="text-xl">Anfrage an {c.provider.displayName}</h2>
        <p className="text-sm text-muted">Passung {c.score}/100 · {c.reasons.join(" · ")}</p>
      </header>
      <ShareDialog
        projectId={id}
        requirementId={reqId}
        providerId={providerId}
        providerName={c.provider.displayName}
        viaEmail={!c.provider.companyId}
        sender={{ name: data.me.name, company: data.company.name }}
        fields={fields}
      />
    </div>
  );
}
