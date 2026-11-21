import { BUDGET_BANDS, DISTRIBUTION_CHANNELS, GENRES, PHASE_LABELS, PROJECT_TYPES, countryName } from "@/domain/projects/catalog";
import type { Conditions } from "./rules";

const list = (keys: string[], map: Record<string, string>) => keys.map((k) => map[k] ?? k).join(", ");

/** Bedingungen einer Regel in verständlichem Deutsch, z. B. für "Warum wird mir das vorgeschlagen?" */
export function describeConditions(c: Conditions): string[] {
  const out: string[] = [];
  if (c.phase_in) out.push(`Phase: ${list(c.phase_in, PHASE_LABELS)}`);
  if (c.project_type_in) out.push(`Projektart: ${list(c.project_type_in, PROJECT_TYPES)}`);
  if (c.country_count_gte) out.push(c.country_count_gte === 2 ? "mindestens zwei Länder beteiligt" : `mindestens ${c.country_count_gte} Länder beteiligt`);
  if (c.countries_any) out.push(`Land: ${c.countries_any.map((x) => countryName(x)).join(", ")}`);
  if (c.budget_band_gte) out.push(`Budget ab ${BUDGET_BANDS[c.budget_band_gte].replace(/^bis /, "").split(" – ")[0]}`);
  if (c.budget_band_lte) out.push(`Budget bis ${BUDGET_BANDS[c.budget_band_lte].split(" – ").at(-1)?.replace(/^bis /, "")}`);
  if (c.has_locations === true) out.push("Drehorte sind erfasst");
  if (c.has_locations === false) out.push("noch keine Drehorte erfasst");
  if (c.genres_any) out.push(`Genre: ${list(c.genres_any, GENRES)}`);
  if (c.distribution_any) out.push(`Auswertung: ${list(c.distribution_any, DISTRIBUTION_CHANNELS)}`);
  return out;
}

export const PRIORITY_LABEL: Record<number, string> = { 1: "Wichtig", 2: "Empfohlen", 3: "Optional" };
