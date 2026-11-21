import { z } from "zod";
import {
  BUDGET_BANDS,
  COUNTRY_ROLES,
  DISTRIBUTION_CHANNELS,
  FINANCING_STATUS,
  GENRES,
  PHASE_KEYS,
  PROJECT_ROLES,
  PROJECT_TYPES,
} from "./catalog";

const keys = <T extends Record<string, string>>(m: T) => Object.keys(m) as [keyof T & string, ...(keyof T & string)[]];
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);
const optionalDate = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional()
  .transform((v) => v ?? null)
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Ungültiges Datum");

export const countrySchema = z.object({
  code: z
    .string()
    .trim()
    .length(2)
    .transform((c) => c.toUpperCase()),
  role: z.enum(keys(COUNTRY_ROLES)),
});

export const locationSchema = z.object({
  countryCode: z
    .string()
    .trim()
    .length(2, "Land fehlt")
    .transform((c) => c.toUpperCase()),
  region: optionalText(120),
  city: optionalText(120),
  description: optionalText(500),
});

export const projectInputSchema = z
  .object({
    title: z.string().trim().min(1, "Bitte einen Titel angeben").max(200),
    projectType: z.enum(keys(PROJECT_TYPES), { message: "Bitte eine Projektart wählen" }),
    genres: z.array(z.enum(keys(GENRES))).max(5, "Höchstens 5 Genres").default([]),
    description: optionalText(1000),
    phase: z.enum(PHASE_KEYS, { message: "Bitte die aktuelle Phase wählen" }),
    countries: z.array(countrySchema).min(1, "Bitte mindestens ein Land angeben"),
    locations: z.array(locationSchema).max(50).default([]),
    plannedStart: optionalDate,
    plannedEnd: optionalDate,
    budgetBand: z.enum(keys(BUDGET_BANDS), { message: "Bitte eine Budgetspanne wählen" }),
    distributionChannels: z.array(z.enum(keys(DISTRIBUTION_CHANNELS))).default([]),
  })
  .superRefine((p, ctx) => {
    const primaries = p.countries.filter((c) => c.role === "primary");
    if (primaries.length !== 1) {
      ctx.addIssue({ code: "custom", path: ["countries"], message: "Bitte genau ein Hauptland festlegen" });
    }
    const seen = new Set<string>();
    for (const c of p.countries) {
      const k = `${c.code}:${c.role}`;
      if (seen.has(k)) ctx.addIssue({ code: "custom", path: ["countries"], message: "Ein Land ist doppelt angegeben" });
      seen.add(k);
    }
    if (p.plannedStart && p.plannedEnd && p.plannedEnd < p.plannedStart) {
      ctx.addIssue({ code: "custom", path: ["plannedEnd"], message: "Das Ende liegt vor dem Start" });
    }
  });
export type ProjectInput = z.input<typeof projectInputSchema>;
export type ProjectData = z.output<typeof projectInputSchema>;

export const financialsInputSchema = z.object({
  financingStatus: z.enum(keys(FINANCING_STATUS)),
  currency: z
    .string()
    .trim()
    .length(3)
    .transform((c) => c.toUpperCase())
    .default("EUR"),
  /** Exaktes Budget in ganzen Euro (bzw. Währungseinheiten); leer = nicht angegeben */
  budgetTotal: z
    .union([z.number(), z.string()])
    .nullable()
    .optional()
    .transform((v, ctx) => {
      if (v === null || v === undefined || v === "") return null;
      const n = typeof v === "number" ? v : Number(String(v).replace(/[.\s]/g, "").replace(",", "."));
      if (!Number.isFinite(n) || n < 0 || n > 1e12) {
        ctx.addIssue({ code: "custom", message: "Bitte einen gültigen Betrag angeben" });
        return z.NEVER;
      }
      return Math.round(n);
    }),
});
export type FinancialsInput = z.input<typeof financialsInputSchema>;

export const memberInputSchema = z.object({
  userId: z.uuid(),
  role: z.enum(keys(PROJECT_ROLES)),
  canViewFinancials: z.boolean().default(false),
});
