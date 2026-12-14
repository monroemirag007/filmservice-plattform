"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string; soon?: boolean };

/** Navigation mit Markierung der aktuellen Seite (aria-current), auch für Unterseiten. */
export function NavLinks({ items, soonLabel, variant = "sidebar" }: { items: NavItem[]; soonLabel: string; variant?: "sidebar" | "mobile" }) {
  const pathname = usePathname();
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  return (
    <ul className="space-y-0.5">
      {items.map((item) =>
        item.soon ? (
          <li key={item.href} className="flex items-center justify-between rounded-lg px-3 py-2 text-sm text-muted">
            {item.label}
            <span className="rounded-full border border-line px-1.5 text-[10px] tracking-wider uppercase">{soonLabel}</span>
          </li>
        ) : (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={isActive(item.href) ? "page" : undefined}
              // Mobiles Menü (<details>) nach dem Antippen schließen – das Layout bleibt beim Seitenwechsel bestehen
              onClick={(e) => e.currentTarget.closest("details")?.removeAttribute("open")}
              className={`block rounded-lg px-3 py-2 text-sm transition hover:bg-surface-2 hover:text-text aria-[current=page]:bg-surface-2 aria-[current=page]:text-text ${
                variant === "mobile" ? "text-text" : "text-muted"
              } aria-[current=page]:shadow-[inset_2px_0_0_var(--color-accent)]`}
            >
              {item.label}
            </Link>
          </li>
        ),
      )}
    </ul>
  );
}
