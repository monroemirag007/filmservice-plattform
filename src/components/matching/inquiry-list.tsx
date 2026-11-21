import Link from "next/link";
import { INQUIRY_STATUS, OUTCOMES } from "@/domain/matching/service";
import type { Snapshot } from "@/domain/matching/share";

type Row = {
  id: string;
  status: keyof typeof INQUIRY_STATUS;
  outcome: keyof typeof OUTCOMES | null;
  sentAt: Date | null;
  providerName: string;
  projectTitle: string | null;
  snapshot: Snapshot;
  unread: number;
};

const tone: Record<string, string> = {
  sent: "border-line text-muted",
  viewed: "border-line text-text",
  accepted: "border-ok/50 text-ok",
  in_contact: "border-accent/50 text-accent",
  declined: "border-danger/50 text-danger",
  closed: "border-line text-muted",
  draft: "border-line text-muted",
};

export function InquiryList({ rows, side, empty }: { rows: Row[]; side: "project" | "provider"; empty: string }) {
  if (!rows.length) return <p className="card text-sm text-muted">{empty}</p>;
  return (
    <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
      {rows.map((r) => {
        const need = r.snapshot.fields.find((f) => f.key === "requirement")?.value;
        return (
          <li key={r.id}>
            <Link href={`/inquiries/${r.id}`} className="grid gap-1 px-4 py-3 hover:bg-surface-2 sm:grid-cols-[1fr_auto] sm:items-center">
              <span className="min-w-0">
                <span className="block truncate text-sm text-text">{side === "project" ? r.providerName : r.snapshot.sender.company}</span>
                <span className="block truncate text-xs text-muted">
                  {need}{side === "project" && r.projectTitle ? ` · ${r.projectTitle}` : ""} · {r.sentAt?.toLocaleDateString("de-DE")}
                  {r.unread ? ` · ${r.unread} Nachricht${r.unread === 1 ? "" : "en"}` : ""}
                </span>
              </span>
              <span className={`justify-self-start rounded-full border px-2.5 py-0.5 text-xs sm:justify-self-end ${tone[r.status]}`}>
                {INQUIRY_STATUS[r.status]}{r.outcome ? `: ${OUTCOMES[r.outcome]}` : ""}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
