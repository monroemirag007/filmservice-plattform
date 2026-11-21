/**
 * Matching-Engine v1: transparente Punktzahl 0–100 mit Begründung je Kriterium.
 *
 *   Region             40  – deckt der Anbieter die Länder des Projekts ab?
 *   Verifizierung      25  – nach den fünf Pflichtkriterien geprüft?
 *   Spezialisierung    15  – auf diese Projektart spezialisiert?
 *   Leistung genau     10  – exakt die gesuchte Leistung oder nur der Oberbereich?
 *   Aktualität         10  – wie frisch sind die Profilangaben?
 *
 * Bewusst NICHT bewertet: Partnerstatus (Entscheidung E9 – Partner werden gekennzeichnet,
 * nicht bevorzugt) und Budget (Finanzdaten fließen nie ins Matching).
 */
export const ENGINE_VERSION = "match-v1";

export type MatchProject = {
  projectType: string;
  countries: { code: string; role: string }[];
};

export type MatchProvider = {
  verificationStatus: string;
  sourceUpdatedAt: Date | null;
  services: { categoryId: string; projectTypes: string[] }[];
  regions: { countryCode: string; remotePossible: boolean }[];
};

export type MatchTarget = { categoryId: string; parentCategoryId: string | null };

export type MatchResult = { score: number; reasons: string[] };

const MONTH = 30 * 24 * 3600 * 1000;

export function scoreProvider(target: MatchTarget, project: MatchProject, provider: MatchProvider, now = new Date()): MatchResult | null {
  const reasons: string[] = [];
  let score = 0;

  // Leistung (Ausschlusskriterium + 10)
  const exact = provider.services.find((s) => s.categoryId === target.categoryId);
  const parent = target.parentCategoryId ? provider.services.find((s) => s.categoryId === target.parentCategoryId) : undefined;
  const service = exact ?? parent;
  if (!service) return null;
  if (exact) {
    score += 10;
    reasons.push("bietet genau diese Leistung an");
  } else {
    score += 5;
    reasons.push("bietet den Leistungsbereich insgesamt an");
  }

  // Region (Ausschlusskriterium + bis 40)
  const projectCountries = [...new Set(project.countries.map((c) => c.code))];
  const primary = project.countries.find((c) => c.role === "primary")?.code;
  const covered = projectCountries.filter((c) => provider.regions.some((r) => r.countryCode === c));
  const remote = provider.regions.some((r) => r.remotePossible);
  if (covered.length === projectCountries.length && covered.length > 0) {
    score += 40;
    reasons.push(projectCountries.length > 1 ? "deckt alle Projektländer ab" : "im Projektland tätig");
  } else if (covered.length > 0) {
    score += primary && covered.includes(primary) ? 30 : 20;
    reasons.push(`tätig in ${covered.length} von ${projectCountries.length} Projektländern`);
  } else if (remote) {
    score += 15;
    reasons.push("arbeitet auch aus der Ferne");
  } else {
    return null;
  }

  // Verifizierung (25)
  if (provider.verificationStatus === "verified") {
    score += 25;
    reasons.push("verifiziert nach allen fünf Kriterien");
  }

  // Spezialisierung auf die Projektart (15 bzw. 7 für Generalisten)
  if (service.projectTypes.includes(project.projectType)) {
    score += 15;
    reasons.push("auf diese Projektart spezialisiert");
  } else if (service.projectTypes.length === 0) {
    score += 7;
  }

  // Aktualität (10)
  const age = provider.sourceUpdatedAt ? now.getTime() - provider.sourceUpdatedAt.getTime() : Infinity;
  if (age <= 6 * MONTH) {
    score += 10;
    reasons.push("Angaben in den letzten 6 Monaten aktualisiert");
  } else if (age <= 12 * MONTH) {
    score += 5;
  } else {
    reasons.push("Angaben älter als ein Jahr");
  }

  return { score: Math.min(100, score), reasons };
}
