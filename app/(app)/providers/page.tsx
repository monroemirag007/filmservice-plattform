import Link from "next/link";
import { getAppContext } from "@/lib/session";
import { withRequestContext } from "@/infra/db/context";
import { listCategories, listProviders } from "@/domain/providers/service";
import { COUNTRY_CODES, countryName } from "@/domain/projects/catalog";
import { PartnerBadge, SourceLine, VerificationBadge } from "@/components/providers/badges";

export const metadata = { title: "Anbieter" };

type Search = { category?: string; country?: string; verified?: string; q?: string };

export default async function ProvidersPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { user } = await getAppContext();
  const filter = {
    categoryKey: sp.category || undefined,
    country: sp.country && /^[A-Z]{2}$/.test(sp.country) ? sp.country : undefined,
    verifiedOnly: sp.verified === "1",
    q: sp.q?.trim().slice(0, 100) || undefined,
  };
  const [cats, providers] = await withRequestContext({ userId: user.id }, async (tx) => [
    await listCategories(tx),
    await listProviders(tx, filter),
  ] as const);
  const catName = cats.flatMap((c) => [c, ...c.children]).find((c) => c.key === filter.categoryKey)?.name;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <h1 className="text-2xl">Anbieter{catName ? `: ${catName}` : ""}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Geprüfte und kuratierte Dienstleister für Filmproduktionen. Jedes Profil zeigt, woher die Angaben stammen und wann sie zuletzt aktualisiert wurden.
        </p>
      </header>

      <form className="card grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end" role="search">
        <div>
          <label className="label" htmlFor="f-cat">Leistung</label>
          <select id="f-cat" name="category" className="input" defaultValue={filter.categoryKey ?? ""}>
            <option value="">Alle</option>
            {cats.map((c) => (
              <optgroup key={c.id} label={c.name}>
                <option value={c.key}>{c.name} (alle)</option>
                {c.children.map((s) => <option key={s.id} value={s.key}>{s.name}</option>)}
              </optgroup>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="f-country">Land</label>
          <select id="f-country" name="country" className="input" defaultValue={filter.country ?? ""}>
            <option value="">Alle</option>
            {[...COUNTRY_CODES].sort((a, b) => countryName(a).localeCompare(countryName(b), "de")).map((c) => (
              <option key={c} value={c}>{countryName(c)}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="f-q">Suche</label>
          <input id="f-q" name="q" className="input" defaultValue={filter.q ?? ""} placeholder="Name oder Stichwort" />
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-muted">
            <input type="checkbox" name="verified" value="1" defaultChecked={filter.verifiedOnly} className="accent-[var(--color-accent)]" />
            nur verifiziert
          </label>
          <button className="btn-primary">Filtern</button>
        </div>
      </form>

      {providers.length === 0 ? (
        <div className="card text-center text-sm text-muted">
          Für diese Auswahl gibt es noch keine Anbieter. Das Netzwerk wächst schrittweise.{" "}
          <Link href="/providers" className="text-accent hover:underline">Filter zurücksetzen</Link>
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {providers.map((p) => (
            <li key={p.id}>
              <Link href={`/providers/${p.id}`} className="card flex h-full flex-col gap-3 transition hover:border-accent/50">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h2 className="font-sans text-base font-semibold text-text">{p.displayName}</h2>
                  <span className="flex gap-1.5">
                    {p.isPartner && <PartnerBadge />}
                    <VerificationBadge status={p.verificationStatus} />
                  </span>
                </div>
                {p.description && <p className="line-clamp-3 text-sm text-muted">{p.description}</p>}
                <p className="text-xs text-text">{p.services.map((s) => s.name).join(" · ")}</p>
                <p className="text-xs text-muted">
                  {[...new Set(p.regions.map((r) => (r.region ? `${r.region} (${r.countryCode})` : countryName(r.countryCode))))].join(", ")}
                  {p.regions.some((r) => r.remotePossible) ? " · auch remote" : ""}
                </p>
                <div className="mt-auto"><SourceLine name={p.sourceName} updatedAt={p.sourceUpdatedAt} /></div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
