import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { features } from "@/lib/features";
import { DEFAULT_LOCALE, INTL_LOCALE, LOCALE_COOKIE, isLocale, type Locale } from "./config";
import { de, type Messages } from "./messages/de";
import { en } from "./messages/en";

export const MESSAGES: Record<Locale, Messages> = { de, en };

/** Sprache aus dem Cookie; solange der Schalter aus ist, immer Deutsch. */
export const getLocale = cache(async (): Promise<Locale> => {
  if (!features.englishUi) return DEFAULT_LOCALE;
  const v = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(v) ? v : DEFAULT_LOCALE;
});

export async function getMessages() {
  const locale = await getLocale();
  return { locale, m: MESSAGES[locale], intl: INTL_LOCALE[locale] };
}
