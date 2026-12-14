/** Sprachen der Oberfläche. Deutsch ist Quelle und Standard; Englisch wird schrittweise übersetzt (E4). */
export const LOCALES = ["de", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "de";
export const LOCALE_COOKIE = "locale";

export const LOCALE_NAMES: Record<Locale, string> = { de: "Deutsch", en: "English" };
/** Für Datums- und Zahlenformate */
export const INTL_LOCALE: Record<Locale, string> = { de: "de-DE", en: "en-GB" };

export function isLocale(v: unknown): v is Locale {
  return typeof v === "string" && (LOCALES as readonly string[]).includes(v);
}

/** Platzhalter {name} ersetzen. Unbekannte Platzhalter bleiben sichtbar, damit Lücken auffallen. */
export function format(template: string, vars: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** Einfache Pluralform: "one" bei 1, sonst "other". */
export function plural(n: number, forms: { one: string; other: string }): string {
  return format(n === 1 ? forms.one : forms.other, { n });
}
