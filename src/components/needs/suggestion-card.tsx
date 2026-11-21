import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { PRIORITY_LABEL } from "@/domain/needs/describe";
import type { DetectedNeed } from "@/domain/needs/rules";
import { decideSuggestionAction } from "@/actions/needs";

const priorityStyle: Record<number, string> = {
  1: "border-accent/50 bg-accent/10 text-accent",
  2: "border-line text-text",
  3: "border-line text-muted",
};

/** Ein erkannter Bedarf mit Begründung und den Knöpfen Übernehmen / Nicht relevant. */
export function SuggestionCard({
  need,
  reasons,
  projectId,
  canEdit,
  compact = false,
}: {
  need: DetectedNeed;
  reasons: string[];
  projectId: string;
  canEdit: boolean;
  compact?: boolean;
}) {
  return (
    <li className="rounded-lg border border-line bg-bg/40 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-text">{need.title}</p>
          {need.serviceCategoryName !== need.title && <p className="text-xs text-muted">{need.serviceCategoryName}</p>}
        </div>
        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] ${priorityStyle[need.priority] ?? ""}`}>
          {PRIORITY_LABEL[need.priority]}
        </span>
      </div>
      {!compact && <p className="mt-2 text-sm text-muted">{need.rationale}</p>}
      <details className="mt-2 text-xs text-muted">
        <summary className="cursor-pointer hover:text-text">Warum?</summary>
        {compact && <p className="mt-1">{need.rationale}</p>}
        <ul className="mt-1 list-disc pl-4">
          {reasons.map((r) => <li key={r}>{r}</li>)}
        </ul>
      </details>
      <Link href={`/providers?category=${need.serviceCategoryKey}`} className="mt-1 inline-block text-xs text-accent hover:underline">
        Passende Anbieter →
      </Link>
      {canEdit && (
        <ActionForm action={decideSuggestionAction} className="mt-3 flex flex-wrap gap-2">
          <input type="hidden" name="projectId" value={projectId} />
          <input type="hidden" name="ruleId" value={need.ruleId} />
          <button name="decision" value="accept" className="btn-primary px-3 py-1.5">Übernehmen</button>
          <button name="decision" value="dismiss" className="btn-ghost px-3 py-1.5">Nicht relevant</button>
        </ActionForm>
      )}
    </li>
  );
}
