import {
  BUDGET_BANDS,
  COUNTRY_ROLES,
  DISTRIBUTION_CHANNELS,
  GENRES,
  PHASE_LABELS,
  PROJECT_TYPES,
  countryName,
  labelOf,
} from "@/domain/projects/catalog";
import type { ProjectDetail } from "@/domain/projects/service";

/**
 * Was bei einer Vermittlungsanfrage geteilt werden KANN – und was standardmäßig angehakt ist.
 * Budget, Titel und Beschreibung sind bewusst aus. Exakte Finanzdaten sind gar nicht wählbar.
 */
export const SHARE_FIELDS = [
  { key: "requirement", label: "Gesuchte Leistung", default: true, always: true },
  { key: "project_type", label: "Projektart", default: true },
  { key: "phase", label: "Aktuelle Phase", default: true },
  { key: "countries", label: "Länder", default: true },
  { key: "period", label: "Geplanter Zeitraum", default: true },
  { key: "locations", label: "Drehorte", default: false },
  { key: "genres", label: "Genres", default: false },
  { key: "distribution", label: "Geplante Auswertung", default: false },
  { key: "title", label: "Projekttitel", default: false },
  { key: "description", label: "Kurzbeschreibung", default: false },
  { key: "budget_band", label: "Budgetspanne", default: false },
  { key: "contact_email", label: "Meine E-Mail-Adresse", default: true },
] as const;
export type ShareFieldKey = (typeof SHARE_FIELDS)[number]["key"];
export const SHARE_FIELD_KEYS = SHARE_FIELDS.map((f) => f.key) as [ShareFieldKey, ...ShareFieldKey[]];

export type Snapshot = {
  version: 1;
  sender: { name: string; company: string; email?: string };
  fields: { key: ShareFieldKey; label: string; value: string }[];
};

const fmt = (d: string | null) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString("de-DE") : null);

/** Anzeigetext je Feld – genau das sieht der Anbieter. Aus DB-Werten, nie aus Formulareingaben. */
export function fieldValue(
  key: ShareFieldKey,
  p: ProjectDetail,
  requirement: { title: string; description: string | null; categoryName: string | null },
  senderEmail: string,
): string | null {
  switch (key) {
    case "requirement":
      return [requirement.categoryName ?? requirement.title, requirement.categoryName && requirement.title !== requirement.categoryName ? requirement.title : null]
        .filter(Boolean)
        .join(" – ");
    case "project_type":
      return labelOf(PROJECT_TYPES, p.projectType);
    case "phase":
      return p.phaseKey ? PHASE_LABELS[p.phaseKey] : null;
    case "countries": {
      const by = new Map<string, string[]>();
      for (const c of p.countries) by.set(c.code, [...(by.get(c.code) ?? []), labelOf(COUNTRY_ROLES, c.role)]);
      return [...by].map(([code, roles]) => `${countryName(code)} (${roles.join(", ")})`).join("; ") || null;
    }
    case "period":
      return p.plannedStart || p.plannedEnd ? `${fmt(p.plannedStart) ?? "offen"} – ${fmt(p.plannedEnd) ?? "offen"}` : null;
    case "locations":
      return p.locations.map((l) => [l.city, l.region, countryName(l.countryCode)].filter(Boolean).join(", ")).join("; ") || null;
    case "genres":
      return p.genres.map((g) => labelOf(GENRES, g)).join(", ") || null;
    case "distribution":
      return p.distributionChannels.map((d) => labelOf(DISTRIBUTION_CHANNELS, d)).join(", ") || null;
    case "title":
      return p.title;
    case "description":
      return p.description;
    case "budget_band":
      return labelOf(BUDGET_BANDS, p.budgetBand);
    case "contact_email":
      return senderEmail;
  }
}

export function buildSnapshot(
  fields: ShareFieldKey[],
  p: ProjectDetail,
  requirement: { title: string; description: string | null; categoryName: string | null },
  sender: { name: string; email: string; company: string },
): Snapshot {
  const chosen = new Set<ShareFieldKey>(["requirement", ...fields]);
  const out: Snapshot["fields"] = [];
  for (const f of SHARE_FIELDS) {
    if (!chosen.has(f.key) || f.key === "contact_email") continue;
    const value = fieldValue(f.key, p, requirement, sender.email);
    if (value) out.push({ key: f.key, label: f.label, value });
  }
  return {
    version: 1,
    sender: { name: sender.name, company: sender.company, ...(chosen.has("contact_email") ? { email: sender.email } : {}) },
    fields: out,
  };
}
