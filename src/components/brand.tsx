import Link from "next/link";

/** Bildmarke: Filmbild mit gekreuzten Lichtbögen. */
export function BrandMark({ className = "h-8 w-8 shrink-0" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect x="0.5" y="0.5" width="31" height="31" rx="4" fill="oklch(13% 0.03 262)" stroke="oklch(33% 0.04 262)" />
      <g fill="none" stroke="oklch(91% 0.006 262)" strokeWidth="1.4" strokeLinecap="round">
        <path d="M10 10c4 3 8 9 12 12" />
        <path d="M22 10c-4 3-8 9-12 12" />
        <path d="M10 10c3 0 4 2 6 6" opacity=".55" />
        <path d="M22 22c-3 0-4-2-6-6" opacity=".55" />
      </g>
    </svg>
  );
}

/** Logo mit Wortmarke und Claim, verlinkt auf die Startseite. */
export function Brand({ href = "/", tagline = true }: { href?: string; tagline?: boolean }) {
  return (
    <Link href={href} className="flex items-center gap-3">
      <BrandMark />
      <span className="leading-tight">
        <span className="block font-display text-base text-text">Cinematic Sense</span>
        {tagline && <span className="block text-[10px] tracking-[0.25em] text-muted uppercase">Betriebssystem für Filmprojekte</span>}
      </span>
    </Link>
  );
}
