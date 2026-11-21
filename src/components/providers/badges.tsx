import { VERIFICATION_STATUS, type VerificationStatus } from "@/domain/providers/verification";

const style: Record<VerificationStatus, string> = {
  verified: "border-ok/50 bg-ok/10 text-ok",
  pending: "border-warn/50 text-warn",
  unverified: "border-line text-muted",
  suspended: "border-danger/50 text-danger",
};

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  return (
    <span className={`rounded-full border px-2 py-0.5 text-[11px] whitespace-nowrap ${style[status]}`}>
      {status === "verified" ? "✓ " : ""}{VERIFICATION_STATUS[status]}
    </span>
  );
}

/** Partner werden gekennzeichnet, aber nicht bevorzugt sortiert (Entscheidung E9). */
export function PartnerBadge() {
  return <span className="rounded-full border border-accent/50 px-2 py-0.5 text-[11px] whitespace-nowrap text-accent">Partner</span>;
}

/** Herkunft und Stand – Pflichtangabe für jedes Profil (Abnahmekriterium Phase 5). */
export function SourceLine({ name, updatedAt }: { name: string; updatedAt: Date | null }) {
  return (
    <p className="text-xs text-muted">
      Quelle: {name} · Stand {updatedAt ? updatedAt.toLocaleDateString("de-DE") : "unbekannt"}
    </p>
  );
}
