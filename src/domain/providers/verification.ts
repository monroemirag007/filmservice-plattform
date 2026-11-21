/**
 * Verifizierungskriterien – Vorgabe der Inhaberin vom 21.11.2026. Alle fünf sind Pflicht;
 * die Datenbank erzwingt das (Constraint providers_verified_needs_all_criteria_check).
 */
export const VERIFICATION_CRITERIA = [
  {
    key: "identity",
    label: "Unternehmensidentität",
    goal: "Reales, identifizierbares Unternehmen oder selbstständige berufliche Tätigkeit.",
    evidence: ["Vollständiger Unternehmensname", "Geschäftsadresse", "Impressum bzw. Unternehmensangaben", "Handelsregisterauszug, sofern vorhanden", "USt-ID oder Steuernummer, soweit für die Prüfung erforderlich"],
  },
  {
    key: "qualification",
    label: "Fachliche Qualifikation",
    goal: "Die angebotene Dienstleistung wird professionell erbracht.",
    evidence: ["Berufliche Qualifikationen", "Zertifikate oder Zulassungen, sofern erforderlich", "Referenzprojekte", "Relevante Branchenerfahrung", "Portfolio oder Unternehmenspräsentation"],
  },
  {
    key: "industry_relevance",
    label: "Branchenrelevanz",
    goal: "Tatsächlich relevant für Filmproduktionen.",
    evidence: ["Erfahrung mit Film- oder Medienproduktionen", "Relevante Kunden oder Referenzen", "Kenntnis der Produktionsabläufe", "Verständnis branchenspezifischer Anforderungen"],
  },
  {
    key: "legal_compliance",
    label: "Rechtliche und wirtschaftliche Seriosität",
    goal: "Notwendige rechtliche und wirtschaftliche Voraussetzungen sind erfüllt.",
    evidence: ["Erforderliche Berufszulassungen", "Berufs- oder Betriebshaftpflicht, sofern relevant", "Gesetzlich erforderliche Genehmigungen", "Bestätigung der Datenschutzanforderungen"],
  },
  {
    key: "collaboration",
    label: "Professionelle Zusammenarbeit",
    goal: "Verlässliche Zusammenarbeit ist möglich.",
    evidence: ["Erreichbare Kontaktperson", "Klare Leistungsbeschreibung", "Transparente Kontakt- und Anfragewege", "Nachvollziehbare Angebotsstruktur", "Verbindliche Kommunikation"],
  },
] as const;

export type CriterionKey = (typeof VERIFICATION_CRITERIA)[number]["key"];
export const CRITERION_KEYS = VERIFICATION_CRITERIA.map((c) => c.key) as [CriterionKey, ...CriterionKey[]];

export const VERIFICATION_STATUS = {
  unverified: "Nicht verifiziert",
  pending: "Wartet auf Freigabe",
  verified: "Verifiziert",
  suspended: "Gesperrt",
} as const;
export type VerificationStatus = keyof typeof VERIFICATION_STATUS;

export function missingCriteria(basis: string[]): CriterionKey[] {
  return CRITERION_KEYS.filter((k) => !basis.includes(k));
}
