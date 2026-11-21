import Link from "next/link";
import { redirect } from "next/navigation";
import { getAppContext } from "@/lib/session";
import { withRequestContext } from "@/infra/db/context";
import { listProviders, startAreaCoverage } from "@/domain/providers/service";
import { START_AREAS } from "@/domain/providers/start-areas";
import { CSV_COLUMNS } from "@/domain/providers/sources";
import { importCsvAction } from "@/actions/providers";
import { ActionForm } from "@/components/action-form";
import { PartnerBadge, SourceLine, VerificationBadge } from "@/components/providers/badges";

export const metadata = { title: "Anbieter verwalten" };

export default async function AdminProvidersPage() {
  const { user } = await getAppContext();
  if (!user.isPlatformAdmin) redirect("/dashboard");
  const { all, coverage } = await withRequestContext({ userId: user.id }, async (tx) => ({
    all: await listProviders(tx, { includeInactive: true }),
    coverage: await startAreaCoverage(tx, START_AREAS),
  }));
  const pending = all.filter((p) => p.verificationStatus === "pending");
  const covered = coverage.filter((c) => c.visible > 0).length;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Plattform-Administration</p>
          <h1 className="text-2xl">Anbieter verwalten</h1>
        </div>
        <Link href="/admin/providers/new" className="btn-primary">+ Anbieter erfassen</Link>
      </header>

      <section className="card space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg">Startbereiche</h2>
          <span className="text-sm text-muted tabular-nums">{covered} von {coverage.length} Bereichen mit sichtbarem Partner</span>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {coverage.map((c) => (
            <li key={c.key} className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2 text-sm">
              <Link href={`/providers?category=${c.key}`} className="hover:text-accent">{c.label}</Link>
              <span className="flex items-center gap-2 text-xs tabular-nums">
                <span className={c.verified ? "text-ok" : "text-muted"}>{c.verified} verifiziert</span>
                <span className="text-muted">· {c.visible} sichtbar · {c.total} gesamt</span>
                <span className={`h-2 w-2 rounded-full ${c.verified ? "bg-ok" : c.visible ? "bg-warn" : "bg-danger"}`} aria-hidden />
              </span>
            </li>
          ))}
        </ul>
      </section>

      {pending.length > 0 && (
        <section className="card space-y-3 border-warn/40">
          <h2 className="text-lg">Warten auf Freigabe ({pending.length})</h2>
          <ul className="divide-y divide-line">
            {pending.map((p) => (
              <li key={p.id} className="flex justify-between gap-3 py-2 text-sm">
                <Link href={`/admin/providers/${p.id}`} className="text-text hover:text-accent">{p.displayName}</Link>
                <span className="text-xs text-muted">Selbstregistrierung · {p.sourceUpdatedAt?.toLocaleDateString("de-DE")}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card space-y-3">
        <h2 className="text-lg">Alle Anbieter ({all.length})</h2>
        <ul className="divide-y divide-line">
          {all.map((p) => (
            <li key={p.id} className="grid gap-1 py-3 sm:grid-cols-[1fr_auto] sm:items-center">
              <div>
                <Link href={`/admin/providers/${p.id}`} className="text-sm text-text hover:text-accent">{p.displayName}</Link>
                <p className="text-xs text-muted">{p.services.map((s) => s.name).join(" · ")}</p>
                <SourceLine name={p.sourceName} updatedAt={p.sourceUpdatedAt} />
              </div>
              <div className="flex flex-wrap gap-1.5 sm:justify-end">
                {!p.active && <span className="rounded-full border border-line px-2 py-0.5 text-[11px] text-muted">unsichtbar</span>}
                {p.isPartner && <PartnerBadge />}
                <VerificationBadge status={p.verificationStatus} />
              </div>
            </li>
          ))}
          {!all.length && <li className="py-3 text-sm text-muted">Noch keine Anbieter. Erfasse deine Startpartner einzeln oder per CSV.</li>}
        </ul>
      </section>

      <section className="card space-y-3">
        <h2 className="text-lg">CSV-Import für Startpartner</h2>
        <p className="text-sm text-muted">
          Spalten (Semikolon getrennt, Kopfzeile nötig): <code className="text-text">{CSV_COLUMNS.join(";")}</code>. Mehrere Leistungen bzw. Länder mit „|“ trennen,
          z. B. <code className="text-text">film_insurance|eo_insurance</code> und <code className="text-text">DE|AT</code>. Importierte Anbieter bleiben unsichtbar, bis du sie geprüft hast.
          Gleiche Referenz = Aktualisierung statt Duplikat.
        </p>
        <ActionForm action={importCsvAction} className="space-y-3" resetOnSuccess>
          <input type="file" name="file" accept=".csv,text/csv" className="block text-sm text-muted file:mr-3 file:rounded-lg file:border file:border-line file:bg-surface-2 file:px-3 file:py-1.5 file:text-text" />
          <textarea name="csv" className="input min-h-28 font-mono text-xs" placeholder="… oder Zeilen hier einfügen" />
          <button className="btn-primary">Importieren</button>
        </ActionForm>
        <details className="text-xs text-muted">
          <summary className="cursor-pointer hover:text-text">Gültige Leistungsschlüssel für die zehn Startbereiche</summary>
          <p className="mt-2 font-mono">{START_AREAS.map((a) => a.key).join(" · ")}</p>
        </details>
      </section>
    </div>
  );
}
