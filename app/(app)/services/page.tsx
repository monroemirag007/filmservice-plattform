import Link from "next/link";
import { getAppContext } from "@/lib/session";
import { withRequestContext } from "@/infra/db/context";
import { listCategories } from "@/domain/providers/service";

export const metadata = { title: "Services" };

export default async function ServicesPage() {
  const { user } = await getAppContext();
  const cats = await withRequestContext({ userId: user.id }, (tx) => listCategories(tx));
  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header>
        <h1 className="text-2xl">Services</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Welche professionellen Leistungen eine Filmproduktion braucht, nach Bereichen geordnet. Ein Klick zeigt die passenden Anbieter.
        </p>
      </header>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cats.map((c) => (
          <section key={c.id} className="card flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-base">
                <Link href={`/providers?category=${c.key}`} className="hover:text-accent">{c.name}</Link>
              </h2>
              <span className="text-xs text-muted tabular-nums">{c.total} Anbieter</span>
            </div>
            {c.children.length > 0 && (
              <ul className="space-y-1 text-sm">
                {c.children.map((s) => (
                  <li key={s.id} className="flex justify-between gap-2">
                    <Link href={`/providers?category=${s.key}`} className="text-muted hover:text-text">{s.name}</Link>
                    <span className="text-xs text-muted tabular-nums">{s.providerCount || ""}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
