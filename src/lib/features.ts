/**
 * Schalter für Funktionen, die noch nicht für alle freigegeben sind (Umgebungsvariablen, serverseitig).
 * Planabhängige Funktionen (free/premium) stehen dagegen in `plans.features` – siehe src/domain/plans/service.ts.
 */
export const features = {
  /** Sprachumschalter DE/EN anzeigen. Aus, bis die Übersetzung vollständig ist. */
  englishUi: process.env.FEATURE_ENGLISH_UI === "1",
} as const;
