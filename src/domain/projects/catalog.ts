/**
 * Auswahllisten des Projekt-Assistenten (freigegeben am 21.11.2026, docs/phase-3-projektfelder.md).
 * Die Schlüssel entsprechen den CHECK-Constraints in db/migrations/0005_projects_phase3.sql.
 */
export const PROJECT_TYPES = {
  feature: "Spielfilm",
  documentary: "Dokumentarfilm",
  series: "Serie",
  short: "Kurzfilm",
  commercial: "Werbefilm",
  music_video: "Musikvideo",
  other: "Sonstiges",
} as const;

export const GENRES = {
  drama: "Drama",
  comedy: "Komödie",
  thriller: "Thriller",
  crime: "Krimi",
  horror: "Horror",
  science_fiction: "Science-Fiction",
  fantasy: "Fantasy",
  action: "Action",
  romance: "Liebesfilm",
  family: "Familie/Kinder",
  animation: "Animation",
  biography: "Biografie",
  historical: "Historisch",
  experimental: "Experimentell",
  other: "Sonstiges",
} as const;

export const BUDGET_BANDS = {
  open: "Noch offen",
  lt_100k: "bis 100.000 €",
  "100k_500k": "100.000 – 500.000 €",
  "500k_1m": "500.000 € – 1 Mio. €",
  "1m_5m": "1 – 5 Mio. €",
  gt_5m: "über 5 Mio. €",
} as const;

export const DISTRIBUTION_CHANNELS = {
  cinema: "Kino",
  tv: "TV",
  streaming: "Streaming",
  festival: "Festival",
  online: "Online",
} as const;

export const COUNTRY_ROLES = {
  primary: "Hauptland",
  coproduction: "Koproduktion",
  shooting: "Drehland",
} as const;

export const FINANCING_STATUS = {
  open: "Offen",
  partial: "Teilweise gesichert",
  secured: "Gesichert",
} as const;

export const PROJECT_STATUS = {
  active: "Aktiv",
  on_hold: "Pausiert",
  completed: "Abgeschlossen",
  deletion_pending: "Löschung vorgemerkt",
} as const;

export const PROJECT_ROLES = {
  lead: "Projektleitung",
  editor: "Bearbeitung",
  viewer: "Lesezugriff",
} as const;

export const PHASE_KEYS = [
  "development",
  "financing",
  "pre_production",
  "production",
  "post_production",
  "distribution",
] as const;
export type PhaseKey = (typeof PHASE_KEYS)[number];

export const PHASE_LABELS: Record<PhaseKey, string> = {
  development: "Entwicklung",
  financing: "Finanzierung",
  pre_production: "Vorproduktion",
  production: "Dreh",
  post_production: "Postproduktion",
  distribution: "Auswertung",
};

/** Häufige Produktions- und Koproduktionsländer; Namen kommen aus Intl, damit DE/EN ohne Pflege funktioniert. */
export const COUNTRY_CODES = [
  "DE", "AT", "CH", "FR", "ES", "IT", "PT", "NL", "BE", "LU", "DK", "SE", "NO", "FI", "IS", "IE", "GB",
  "PL", "CZ", "SK", "HU", "SI", "HR", "RS", "BA", "ME", "MK", "AL", "GR", "BG", "RO", "MT", "CY",
  "EE", "LV", "LT", "UA", "GE", "AM", "TR", "MA", "TN", "ZA", "IL", "AE", "IN", "TH", "JP", "KR",
  "CN", "AU", "NZ", "US", "CA", "MX", "BR", "AR", "CO", "CL",
] as const;

export function countryName(code: string, locale = "de"): string {
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

export const labelOf = <T extends Record<string, string>>(map: T, key: string | null | undefined): string =>
  (key && (map as Record<string, string>)[key]) || "–";
