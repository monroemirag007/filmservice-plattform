import { createHash } from "node:crypto";
import { z } from "zod";
import { BUDGET_BANDS, DISTRIBUTION_CHANNELS, GENRES, PHASE_KEYS, PROJECT_TYPES, type PhaseKey } from "@/domain/projects/catalog";

/**
 * Bedarfserkennung, Stufe 1: nachvollziehbares Regelwerk (keine KI).
 * Jede Regel: UND-verknüpfte Bedingungen → Servicekategorie mit Priorität und Begründung.
 * Später kann ein zweiter Detector (z. B. KI) dieselbe Schnittstelle bedienen (origin = 'ai').
 */
const keys = <T extends Record<string, string>>(m: T) => Object.keys(m) as [string, ...string[]];

/** Reihenfolge der Budgetspannen; "open" ist unbekannt und erfüllt keine Budgetbedingung. */
export const BUDGET_ORDER = ["lt_100k", "100k_500k", "500k_1m", "1m_5m", "gt_5m"] as const;
const budgetBand = z.enum(BUDGET_ORDER);

export const conditionsSchema = z
  .object({
    phase_in: z.array(z.enum(PHASE_KEYS)).min(1).optional(),
    project_type_in: z.array(z.enum(keys(PROJECT_TYPES))).min(1).optional(),
    country_count_gte: z.number().int().min(1).optional(),
    countries_any: z.array(z.string().length(2)).min(1).optional(),
    budget_band_gte: budgetBand.optional(),
    budget_band_lte: budgetBand.optional(),
    has_locations: z.boolean().optional(),
    genres_any: z.array(z.enum(keys(GENRES))).min(1).optional(),
    distribution_any: z.array(z.enum(keys(DISTRIBUTION_CHANNELS))).min(1).optional(),
  })
  .strict();
export type Conditions = z.infer<typeof conditionsSchema>;

export const ruleFileSchema = z.object({
  rules: z
    .array(
      z.object({
        key: z.string().regex(/^[a-z0-9-]+$/),
        name: z.string().min(1),
        category: z.string().min(1),
        priority: z.union([z.literal(1), z.literal(2), z.literal(3)]),
        conditions: conditionsSchema,
        rationale: z.string().min(1),
      }),
    )
    .refine((rs) => new Set(rs.map((r) => r.key)).size === rs.length, "Regel-Schlüssel müssen eindeutig sein"),
});
export type RuleDefinition = z.infer<typeof ruleFileSchema>["rules"][number];

/** Fingerabdruck des fachlichen Inhalts; ändert er sich, bekommt die Regel eine neue Version. */
export function ruleFingerprint(r: { name: string; category: string; priority: number; conditions: Record<string, unknown>; rationale: string }): string {
  const stable = JSON.stringify([r.name, r.category, r.priority, sortKeys(r.conditions), r.rationale]);
  return createHash("sha256").update(stable).digest("hex").slice(0, 16);
}
function sortKeys(o: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
}

// ------------------------------------------------------------------ Auswertung

export type ProjectFacts = {
  phase: PhaseKey | null;
  projectType: string;
  countries: string[]; // ISO-Codes, beliebige Rolle
  budgetBand: keyof typeof BUDGET_BANDS | string;
  hasLocations: boolean;
  genres: string[];
  distributionChannels: string[];
};

export type ActiveRule = {
  id: string;
  key: string;
  name: string;
  version: number;
  priority: number;
  conditions: Conditions;
  rationale: string;
  serviceCategoryId: string;
  serviceCategoryKey: string;
  serviceCategoryName: string;
};

export type DetectedNeed = {
  ruleId: string;
  ruleKey: string;
  ruleVersion: number;
  title: string;
  serviceCategoryId: string;
  serviceCategoryKey: string;
  serviceCategoryName: string;
  priority: number;
  rationale: string;
  /** Welche Bedingungen gegriffen haben – für die Anzeige "Warum?" */
  matched: string[];
  conditions: Conditions;
};

const budgetIndex = (b: string) => BUDGET_ORDER.indexOf(b as (typeof BUDGET_ORDER)[number]);

/** Prüft eine Regel; liefert die erfüllten Bedingungen oder null. */
export function matchRule(c: Conditions, f: ProjectFacts): string[] | null {
  const matched: string[] = [];
  const uniqueCountries = [...new Set(f.countries)];
  if (c.phase_in) {
    if (!f.phase || !c.phase_in.includes(f.phase)) return null;
    matched.push("phase");
  }
  if (c.project_type_in) {
    if (!c.project_type_in.includes(f.projectType)) return null;
    matched.push("project_type");
  }
  if (c.country_count_gte !== undefined) {
    if (uniqueCountries.length < c.country_count_gte) return null;
    matched.push("countries");
  }
  if (c.countries_any) {
    if (!c.countries_any.some((x) => uniqueCountries.includes(x.toUpperCase()))) return null;
    matched.push("countries");
  }
  if (c.budget_band_gte || c.budget_band_lte) {
    const i = budgetIndex(f.budgetBand);
    if (i < 0) return null; // Budget noch offen
    if (c.budget_band_gte && i < budgetIndex(c.budget_band_gte)) return null;
    if (c.budget_band_lte && i > budgetIndex(c.budget_band_lte)) return null;
    matched.push("budget");
  }
  if (c.has_locations !== undefined) {
    if (c.has_locations !== f.hasLocations) return null;
    matched.push("locations");
  }
  if (c.genres_any) {
    if (!c.genres_any.some((g) => f.genres.includes(g))) return null;
    matched.push("genres");
  }
  if (c.distribution_any) {
    if (!c.distribution_any.some((d) => f.distributionChannels.includes(d))) return null;
    matched.push("distribution");
  }
  return [...new Set(matched)];
}

/**
 * Erkennt Bedarfe. Mehrere Regeln für dieselbe Servicekategorie werden zu einem Vorschlag zusammengefasst
 * (höchste Priorität gewinnt), damit niemand zweimal "Untertitel" vorgeschlagen bekommt.
 */
export function detectNeeds(facts: ProjectFacts, rules: ActiveRule[]): DetectedNeed[] {
  const byCategory = new Map<string, DetectedNeed>();
  for (const r of rules) {
    const matched = matchRule(r.conditions, facts);
    if (!matched) continue;
    const need: DetectedNeed = {
      ruleId: r.id,
      ruleKey: r.key,
      ruleVersion: r.version,
      title: r.name,
      serviceCategoryId: r.serviceCategoryId,
      serviceCategoryKey: r.serviceCategoryKey,
      serviceCategoryName: r.serviceCategoryName,
      priority: r.priority,
      rationale: r.rationale,
      matched,
      conditions: r.conditions,
    };
    const existing = byCategory.get(r.serviceCategoryId);
    if (!existing || need.priority < existing.priority) byCategory.set(r.serviceCategoryId, need);
  }
  return [...byCategory.values()].sort((a, b) => a.priority - b.priority || a.title.localeCompare(b.title, "de"));
}
