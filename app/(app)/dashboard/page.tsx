import Link from "next/link";
import { getAppContext } from "@/lib/session";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const ctx = await getAppContext();
  const company = ctx.activeCompany!;
  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header>
        <p className="text-sm text-muted">{company.name}</p>
        <h1 className="text-2xl font-semibold">Guten Tag, {ctx.user.name.split(" ")[0]}</h1>
      </header>

      <section className="grid gap-4 md:grid-cols-3">
        {[
          ["Aktive Projekte", "–"],
          ["Offene Anforderungen", "–"],
          ["Laufende Vermittlungen", "–"],
        ].map(([label, value]) => (
          <div key={label} className="card">
            <div className="text-sm text-muted">{label}</div>
            <div className="mt-2 text-3xl font-semibold">{value}</div>
          </div>
        ))}
      </section>

      <section className="card">
        <h2 className="font-semibold">Nächste Schritte</h2>
        <p className="mt-2 text-sm text-muted">
          Projektverwaltung, Bedarfserkennung und Vermittlung folgen in den nächsten Entwicklungsphasen. Bis dahin kannst du
          dein <Link href="/settings/team" className="text-accent hover:underline">Team einladen</Link> und die{" "}
          <Link href="/settings/security" className="text-accent hover:underline">Zwei-Faktor-Anmeldung</Link> einrichten.
        </p>
      </section>
    </div>
  );
}
