import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAppContext } from "@/lib/session";
import { withRequestContext } from "@/infra/db/context";
import { getProvider, listCategories } from "@/domain/providers/service";
import { VERIFICATION_CRITERIA, VERIFICATION_STATUS } from "@/domain/providers/verification";
import { reviewAction, saveCuratedAction } from "@/actions/providers";
import { ActionForm } from "@/components/action-form";
import { ProviderProfileForm } from "@/components/providers/profile-form";
import { toFormValues } from "@/components/providers/to-form-values";
import { SourceLine, VerificationBadge } from "@/components/providers/badges";

export const metadata = { title: "Anbieter prüfen" };

export default async function ReviewProviderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await getAppContext();
  if (!user.isPlatformAdmin) redirect("/dashboard");
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { p, cats } = await withRequestContext({ userId: user.id }, async (tx) => ({ p: await getProvider(tx, id), cats: await listCategories(tx) }));
  if (!p) notFound();
  const evidence = p.verificationEvidence as Record<string, string>;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="space-y-2">
        <Link href="/admin/providers" className="text-sm text-muted hover:text-text">← Anbieter verwalten</Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl">{p.displayName}</h1>
          <VerificationBadge status={p.verificationStatus} />
          {!p.active && <span className="text-xs text-muted">unsichtbar</span>}
        </div>
        <SourceLine name={p.source.name} updatedAt={p.sourceUpdatedAt} />
        {p.active && <Link href={`/providers/${p.id}`} className="text-sm text-accent hover:underline">Öffentliches Profil ansehen</Link>}
      </header>

      <section className="card space-y-4">
        <div>
          <h2 className="text-lg">Prüfung</h2>
          <p className="mt-1 text-sm text-muted">„Verifiziert“ verlangt alle fünf Kriterien. Notiere je Kriterium kurz den geprüften Nachweis – keine Dokumente hochladen.</p>
        </div>
        <ActionForm action={reviewAction} className="space-y-4">
          <input type="hidden" name="providerId" value={p.id} />
          <ol className="space-y-3">
            {VERIFICATION_CRITERIA.map((c, i) => (
              <li key={c.key} className="rounded-lg border border-line p-3">
                <label className="flex items-start gap-3">
                  <input type="checkbox" name={`basis_${c.key}`} defaultChecked={p.verificationBasis.includes(c.key)} className="mt-1 h-4 w-4 accent-[var(--color-accent)]" />
                  <span>
                    <span className="text-sm font-semibold"><span className="font-display text-xs text-accent">{String(i + 1).padStart(2, "0")}</span> {c.label}</span>
                    <span className="block text-xs text-muted">{c.goal}</span>
                  </span>
                </label>
                <details className="mt-1 pl-7 text-xs text-muted">
                  <summary className="cursor-pointer hover:text-text">Mögliche Nachweise</summary>
                  <ul className="mt-1 list-disc pl-4">{c.evidence.map((e) => <li key={e}>{e}</li>)}</ul>
                </details>
                <input name={`evidence_${c.key}`} defaultValue={evidence[c.key] ?? ""} maxLength={300} className="input mt-2" placeholder="Geprüfter Nachweis, z. B. HRB 12345, AG München" aria-label={`Nachweis ${c.label}`} />
              </li>
            ))}
          </ol>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label" htmlFor="status">Status</label>
              <select id="status" name="status" className="input" defaultValue={p.verificationStatus}>
                {Object.entries(VERIFICATION_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
            <label className="flex items-center gap-2 pt-6 text-sm">
              <input type="checkbox" name="active" defaultChecked={p.active} className="h-4 w-4 accent-[var(--color-accent)]" /> Für Produktionen sichtbar
            </label>
            <label className="flex items-center gap-2 pt-6 text-sm">
              <input type="checkbox" name="isPartner" defaultChecked={p.isPartner} className="h-4 w-4 accent-[var(--color-accent)]" /> Als Partner kennzeichnen
            </label>
          </div>
          <div>
            <label className="label" htmlFor="note">Interne Notiz</label>
            <textarea id="note" name="note" defaultValue={p.verificationNote ?? ""} className="input min-h-20" maxLength={1000} />
          </div>
          {p.verifiedAt && <p className="text-xs text-muted">Zuletzt verifiziert am {p.verifiedAt.toLocaleDateString("de-DE")}.</p>}
          <button className="btn-primary">Prüfung speichern</button>
        </ActionForm>
      </section>

      {p.managedBy !== "self" ? (
        <section className="card space-y-4">
          <h2 className="text-lg">Profil bearbeiten</h2>
          <ProviderProfileForm action={saveCuratedAction} initial={toFormValues(p)} providerId={p.id} categories={cats.map((c) => ({ id: c.id, name: c.name, children: c.children }))} submitLabel="Profil speichern" />
        </section>
      ) : (
        <p className="card text-sm text-muted">Dieses Profil pflegt der Anbieter selbst. Inhalte änderst du nur über Rückmeldung an den Anbieter; Sichtbarkeit und Verifizierung legst du hier fest.</p>
      )}
    </div>
  );
}
