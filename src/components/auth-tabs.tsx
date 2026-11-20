import Link from "next/link";

/** Umschalter Registrieren / Anmelden wie im Cinematic Sense-Entwurf; jede Seite bleibt eine eigene Route. */
export function AuthTabs({ active, next }: { active: "register" | "login"; next?: string | null }) {
  const q = next ? `?next=${encodeURIComponent(next)}` : "";
  const tab = (key: "register" | "login", label: string) => (
    <Link
      href={`/${key}${q}`}
      aria-current={active === key ? "page" : undefined}
      className={`flex-1 rounded-md py-2 text-center text-sm font-medium transition ${
        active === key ? "bg-bg text-text shadow" : "text-muted hover:text-text"
      }`}
    >
      {label}
    </Link>
  );
  return (
    <div className="mb-6 flex gap-1 rounded-lg bg-surface-2 p-1">
      {tab("register", "Registrieren")}
      {tab("login", "Anmelden")}
    </div>
  );
}
