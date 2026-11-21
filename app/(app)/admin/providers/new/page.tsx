import Link from "next/link";
import { redirect } from "next/navigation";
import { getAppContext } from "@/lib/session";
import { withRequestContext } from "@/infra/db/context";
import { listCategories } from "@/domain/providers/service";
import { saveCuratedAction } from "@/actions/providers";
import { EMPTY_PROFILE, ProviderProfileForm } from "@/components/providers/profile-form";

export const metadata = { title: "Anbieter erfassen" };

export default async function NewProviderPage() {
  const { user } = await getAppContext();
  if (!user.isPlatformAdmin) redirect("/dashboard");
  const cats = await withRequestContext({ userId: user.id }, (tx) => listCategories(tx));
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <Link href="/admin/providers" className="text-sm text-muted hover:text-text">← Anbieter verwalten</Link>
        <h1 className="mt-2 text-2xl">Anbieter erfassen</h1>
        <p className="mt-1 text-sm text-muted">Kuratierte Erfassung, etwa für Startpartner ohne eigenes Konto. Quelle: „Kuratiert durch Plattform“. Danach prüfen und freischalten.</p>
      </header>
      <div className="card">
        <ProviderProfileForm action={saveCuratedAction} initial={EMPTY_PROFILE} categories={cats.map((c) => ({ id: c.id, name: c.name, children: c.children }))} submitLabel="Anlegen und zur Prüfung" />
      </div>
    </div>
  );
}
