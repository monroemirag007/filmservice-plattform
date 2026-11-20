import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { Brand } from "@/components/brand";

const steps = [
  "Projekt anlegen",
  "Status erfassen",
  "Nächste Schritte erkennen",
  "Services finden",
  "Passende Anbieter",
  "Projekt umsetzen",
];

const problems = [
  "Viele Ansprechpartner",
  "Unterschiedliche Informationsquellen",
  "Unübersichtliche Prozesse",
  "Fehlende Orientierung",
  "Schwer auffindbare Spezialisten",
  "Viel manueller Rechercheaufwand",
];

const examples: [string, string][] = [
  ["Recht", "Medienanwälte und Vertragsservices"],
  ["Versicherung", "Produktions- und Drehversicherungen"],
  ["Locations", "Locations für Film- und Medienproduktionen"],
  ["Finanzierung", "Förderung, Finanzierung und Beratung"],
  ["Equipment", "Technik- und Equipmentanbieter"],
  ["Postproduktion", "Schnitt, Color Grading, Sound, VFX"],
];

const chain = ["Projekt", "Status", "nächster Schritt", "Service", "Anbieter"];

export default async function Home() {
  if (await getSession()) redirect("/dashboard");

  return (
    <div className="bg-night min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Brand />
        <nav className="flex items-center gap-2 sm:gap-4">
          <Link href="/login" className="px-2 text-sm font-medium text-text hover:text-accent">Anmelden</Link>
          <Link href="/register" className="btn-primary">Filmprojekt starten</Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto max-w-4xl px-4 pt-16 pb-20 text-center sm:px-6 sm:pt-24">
          <p className="eyebrow">Das Betriebssystem für Filmprojekte</p>
          <h1 className="mt-6 text-4xl leading-tight text-accent sm:text-6xl">Dein Filmprojekt. Ein klarer Weg zur Umsetzung.</h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-muted">
            Organisiere dein Filmprojekt, erkenne die nächsten Schritte und finde die passenden professionellen Services und Anbieter.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link href="/register" className="btn-primary px-6 py-3">Filmprojekt starten <span aria-hidden>→</span></Link>
            <a href="#so-funktionierts" className="btn-ghost px-6 py-3">So funktioniert’s</a>
          </div>
        </section>

        <section id="so-funktionierts" className="mx-auto max-w-6xl scroll-mt-8 px-4 pb-24 sm:px-6">
          <ol className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3 lg:grid-cols-6">
            {steps.map((s, i) => (
              <li key={s} className="bg-surface px-5 py-6">
                <span className="font-display text-sm text-accent tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                <p className="mt-3 text-sm font-semibold text-text">{s}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mx-auto grid max-w-6xl gap-6 px-4 pb-24 sm:px-6 md:grid-cols-2">
          <div className="card">
            <p className="eyebrow">Das Problem</p>
            <h2 className="mt-4 text-2xl">Filmproduktion bedeutet heute:</h2>
            <ul className="mt-6 space-y-3">
              {problems.map((p) => (
                <li key={p} className="flex gap-3 text-muted">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-danger" aria-hidden />
                  {p}
                </li>
              ))}
            </ul>
          </div>
          <div className="card border-accent/30">
            <p className="eyebrow">Unsere Lösung</p>
            <p className="mt-4 text-lg text-text">
              Die Plattform verbindet dein konkretes Filmprojekt mit den Services und Anbietern, die du in deiner jeweiligen
              Produktionsphase benötigst.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-2 text-sm">
              {chain.map((c, i) => (
                <span key={c} className="flex items-center gap-2">
                  <span className="rounded-full border border-accent/40 bg-accent/10 px-3 py-1 text-accent">{c}</span>
                  {i < chain.length - 1 && <span className="text-muted" aria-hidden>→</span>}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
          <p className="eyebrow">Beispiele</p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {examples.map(([title, text]) => (
              <div key={title} className="rounded-xl border border-line bg-surface p-5">
                <h3 className="text-base text-accent">{title}</h3>
                <p className="mt-2 text-sm text-muted">{text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-t border-line">
          <div className="mx-auto max-w-4xl px-4 py-20 text-center sm:px-6">
            <h2 className="text-3xl text-text">Starte dein Filmprojekt</h2>
            <p className="mt-4 text-muted">From project to production – strukturiert, professionell, europäisch.</p>
            <Link href="/register" className="btn-primary mt-8 px-6 py-3">Filmprojekt starten</Link>
          </div>
        </section>
      </main>
    </div>
  );
}
