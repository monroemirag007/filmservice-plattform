import { and, asc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/infra/db/context";
import {
  companies,
  dataSources,
  providerQualifications,
  providerRegions,
  providers,
  providerServices,
  serviceCategories,
} from "@/infra/db/schema";
import { writeAudit } from "@/domain/shared/audit";
import { DomainError } from "@/domain/shared/errors";
import { PROJECT_TYPES } from "@/domain/projects/catalog";
import { CRITERION_KEYS, missingCriteria } from "./verification";
import type { ExternalProviderSource, RecordIssue } from "./sources";

type Ctx = { userId: string };

function mapDbError(err: unknown): never {
  const msg = err instanceof Error ? `${err.message} ${(err as { cause?: Error }).cause?.message ?? ""}` : "";
  if (msg.includes("only platform admins")) throw new DomainError("Sichtbarkeit, Verifizierung und Herkunft legt nur die Plattform fest.");
  if (msg.includes("row-level security") || msg.includes("permission denied")) throw new DomainError("Dafür fehlt dir die Berechtigung.");
  if (msg.includes("verified_needs_all_criteria")) throw new DomainError("Für „verifiziert“ müssen alle fünf Kriterien geprüft sein.");
  if (msg.includes("providers_company_uq")) throw new DomainError("Diese Firma hat bereits ein Anbieterprofil.");
  throw err;
}

// ------------------------------------------------------------------ Kategorien

export async function listCategories(tx: Tx) {
  const rows = await tx
    .select({
      id: serviceCategories.id,
      key: serviceCategories.key,
      name: serviceCategories.nameDe,
      parentId: serviceCategories.parentId,
      sortOrder: serviceCategories.sortOrder,
      providerCount: sql<number>`(select count(distinct ps.provider_id)::int from ${providerServices} ps
        join ${providers} p on p.id = ps.provider_id and p.active
        where ps.service_category_id = service_categories.id)`,
    })
    .from(serviceCategories)
    .where(eq(serviceCategories.active, true))
    .orderBy(asc(serviceCategories.sortOrder));
  const parents = rows.filter((r) => !r.parentId);
  return parents.map((p) => {
    const children = rows.filter((c) => c.parentId === p.id);
    return { ...p, children, total: p.providerCount + children.reduce((n, c) => n + c.providerCount, 0) };
  });
}

/** Kategorie plus Unterkategorien (Filter „Medienrecht“ findet auch „Musikrechte“). */
async function categoryIdsFor(tx: Tx, key: string): Promise<string[]> {
  const rows = await tx
    .select({ id: serviceCategories.id })
    .from(serviceCategories)
    .where(
      or(
        eq(serviceCategories.key, key),
        sql`${serviceCategories.parentId} = (select id from ${serviceCategories} where key = ${key})`,
      ),
    );
  return rows.map((r) => r.id);
}

// ------------------------------------------------------------------ Lesen

export type ProviderFilter = { categoryKey?: string; country?: string; verifiedOnly?: boolean; q?: string; includeInactive?: boolean };

export async function listProviders(tx: Tx, filter: ProviderFilter = {}) {
  const conds = [];
  if (!filter.includeInactive) conds.push(eq(providers.active, true));
  if (filter.verifiedOnly) conds.push(eq(providers.verificationStatus, "verified"));
  if (filter.q) conds.push(or(ilike(providers.displayName, `%${filter.q}%`), ilike(providers.description, `%${filter.q}%`)));
  if (filter.categoryKey) {
    const ids = await categoryIdsFor(tx, filter.categoryKey);
    if (!ids.length) return [];
    conds.push(sql`exists (select 1 from ${providerServices} ps where ps.provider_id = providers.id and ps.service_category_id in ${ids})`);
  }
  if (filter.country) {
    conds.push(sql`exists (select 1 from ${providerRegions} pr where pr.provider_id = providers.id
      and (pr.country_code = ${filter.country.toUpperCase()} or pr.remote_possible))`);
  }
  const rows = await tx
    .select({
      id: providers.id,
      displayName: providers.displayName,
      description: providers.description,
      verificationStatus: providers.verificationStatus,
      isPartner: providers.isPartner,
      active: providers.active,
      managedBy: providers.managedBy,
      sourceUpdatedAt: providers.sourceUpdatedAt,
      sourceName: dataSources.name,
      sourceKind: dataSources.kind,
    })
    .from(providers)
    .innerJoin(dataSources, eq(dataSources.id, providers.dataSourceId))
    .where(conds.length ? and(...conds) : undefined)
    // Partnerstatus beeinflusst das Ranking bewusst NICHT (Entscheidung E9): verifiziert zuerst, dann Name
    .orderBy(sql`${providers.verificationStatus} = 'verified' desc`, asc(providers.displayName));

  const ids = rows.map((r) => r.id);
  const [svc, reg] = ids.length
    ? await Promise.all([
        tx
          .select({ providerId: providerServices.providerId, name: serviceCategories.nameDe, key: serviceCategories.key })
          .from(providerServices)
          .innerJoin(serviceCategories, eq(serviceCategories.id, providerServices.serviceCategoryId))
          .where(inArray(providerServices.providerId, ids)),
        tx.select().from(providerRegions).where(inArray(providerRegions.providerId, ids)),
      ])
    : [[], []];
  return rows.map((r) => ({
    ...r,
    services: svc.filter((s) => s.providerId === r.id),
    regions: reg.filter((x) => x.providerId === r.id),
  }));
}
export type ProviderListItem = Awaited<ReturnType<typeof listProviders>>[number];

export async function getProvider(tx: Tx, id: string) {
  const [row] = await tx
    .select({ provider: providers, source: dataSources })
    .from(providers)
    .innerJoin(dataSources, eq(dataSources.id, providers.dataSourceId))
    .where(eq(providers.id, id));
  if (!row) return null;
  const [services, regions, qualifications] = await Promise.all([
    tx
      .select({
        categoryId: serviceCategories.id,
        key: serviceCategories.key,
        name: serviceCategories.nameDe,
        note: providerServices.specializationNote,
        projectTypes: providerServices.projectTypes,
      })
      .from(providerServices)
      .innerJoin(serviceCategories, eq(serviceCategories.id, providerServices.serviceCategoryId))
      .where(eq(providerServices.providerId, id))
      .orderBy(asc(serviceCategories.sortOrder)),
    tx.select().from(providerRegions).where(eq(providerRegions.providerId, id)),
    tx.select().from(providerQualifications).where(eq(providerQualifications.providerId, id)),
  ]);
  return { ...row.provider, source: row.source, services, regions, qualifications };
}
export type ProviderDetail = NonNullable<Awaited<ReturnType<typeof getProvider>>>;

export async function getProviderForCompany(tx: Tx, companyId: string) {
  const [row] = await tx.select({ id: providers.id }).from(providers).where(eq(providers.companyId, companyId));
  return row ? getProvider(tx, row.id) : null;
}

// ------------------------------------------------------------------ Profil pflegen (Selbstpflege und Kuration)

const optText = (max: number) =>
  z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));
const optUrl = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^https?:\/\/\S+\.\S+$/i.test(v), "Bitte eine vollständige Adresse mit https:// angeben");

export const profileSchema = z.object({
  displayName: z.string().trim().min(2, "Bitte einen Namen angeben").max(200),
  description: optText(2000),
  website: optUrl,
  contactEmail: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v ? v.toLowerCase() : null))
    .refine((v) => v === null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Bitte eine gültige E-Mail-Adresse angeben"),
  contactPhone: optText(60),
  contactFormUrl: optUrl,
  services: z
    .array(
      z.object({
        categoryId: z.uuid(),
        note: optText(300),
        projectTypes: z.array(z.enum(Object.keys(PROJECT_TYPES) as [string, ...string[]])).default([]),
      }),
    )
    .min(1, "Bitte mindestens eine Leistung auswählen"),
  regions: z
    .array(
      z.object({
        countryCode: z.string().trim().length(2).transform((c) => c.toUpperCase()),
        region: optText(120),
        remotePossible: z.boolean().default(false),
      }),
    )
    .min(1, "Bitte mindestens ein Land angeben, in dem ihr tätig seid"),
  qualifications: z
    .array(z.object({ title: z.string().trim().min(1).max(200), issuer: optText(200), validUntil: optText(10), evidenceUrl: optUrl }))
    .max(20)
    .default([]),
});
export type ProfileInput = z.input<typeof profileSchema>;

async function writeChildren(tx: Tx, providerId: string, data: z.output<typeof profileSchema>) {
  await tx.delete(providerServices).where(eq(providerServices.providerId, providerId));
  await tx.delete(providerRegions).where(eq(providerRegions.providerId, providerId));
  await tx.delete(providerQualifications).where(eq(providerQualifications.providerId, providerId));
  const uniqueServices = [...new Map(data.services.map((s) => [s.categoryId, s])).values()];
  await tx.insert(providerServices).values(
    uniqueServices.map((s) => ({ providerId, serviceCategoryId: s.categoryId, specializationNote: s.note, projectTypes: s.projectTypes })),
  );
  await tx.insert(providerRegions).values(data.regions.map((r) => ({ providerId, ...r })));
  if (data.qualifications.length) {
    await tx.insert(providerQualifications).values(data.qualifications.map((q) => ({ providerId, ...q })));
  }
}

const profileColumns = (d: z.output<typeof profileSchema>) => ({
  displayName: d.displayName,
  description: d.description,
  website: d.website,
  contactEmail: d.contactEmail,
  contactPhone: d.contactPhone,
  contactFormUrl: d.contactFormUrl,
});

/** Selbstpflege durch die Anbieterfirma. Neue Profile sind erst nach Freigabe sichtbar (DB-Trigger). */
export async function saveOwnProfile(tx: Tx, ctx: Ctx & { companyId: string }, input: ProfileInput): Promise<string> {
  const data = profileSchema.parse(input);
  const [company] = await tx.select({ kind: companies.kind }).from(companies).where(eq(companies.id, ctx.companyId));
  if (company?.kind !== "provider") throw new DomainError("Nur Dienstleister-Firmen haben ein Anbieterprofil.");
  const existing = await tx.select({ id: providers.id }).from(providers).where(eq(providers.companyId, ctx.companyId));
  let id = existing[0]?.id;
  if (id) {
    await tx.update(providers).set(profileColumns(data)).where(eq(providers.id, id)).catch(mapDbError);
  } else {
    id = crypto.randomUUID();
    const [src] = await tx.select({ id: dataSources.id }).from(dataSources).where(eq(dataSources.kind, "self_service"));
    await tx
      .insert(providers)
      .values({ id, companyId: ctx.companyId, managedBy: "self", dataSourceId: src!.id, ...profileColumns(data) })
      .catch(mapDbError);
  }
  await writeChildren(tx, id, data).catch(mapDbError);
  await writeAudit(tx, existing.length ? "provider.profile_updated" : "provider.registered", ctx.companyId, "provider", id);
  return id;
}

/** Kuratierte Erfassung durch die Plattform (Startpartner ohne eigenes Konto). */
export async function saveCuratedProvider(tx: Tx, ctx: Ctx, input: ProfileInput, providerId?: string): Promise<string> {
  const data = profileSchema.parse(input);
  let id = providerId;
  if (id) {
    await tx.update(providers).set(profileColumns(data)).where(eq(providers.id, id)).catch(mapDbError);
  } else {
    id = crypto.randomUUID();
    const [src] = await tx.select({ id: dataSources.id }).from(dataSources).where(eq(dataSources.kind, "curated"));
    await tx
      .insert(providers)
      .values({ id, managedBy: "admin", dataSourceId: src!.id, verificationStatus: "unverified", active: false, sourceUpdatedAt: new Date(), ...profileColumns(data) })
      .catch(mapDbError);
  }
  await writeChildren(tx, id, data).catch(mapDbError);
  await writeAudit(tx, providerId ? "provider.curated_updated" : "provider.curated_created", null, "provider", id);
  return id;
}

// ------------------------------------------------------------------ Prüfung & Freigabe (Plattform-Admin)

export const reviewSchema = z.object({
  basis: z.array(z.enum(CRITERION_KEYS)).default([]),
  evidence: z.partialRecord(z.enum(CRITERION_KEYS), z.string().trim().max(300)).default({}),
  note: optText(1000),
  status: z.enum(["unverified", "pending", "verified", "suspended"]),
  active: z.boolean(),
  isPartner: z.boolean(),
});

export async function reviewProvider(tx: Tx, ctx: Ctx, providerId: string, input: z.input<typeof reviewSchema>) {
  const r = reviewSchema.parse(input);
  if (r.status === "verified") {
    const missing = missingCriteria(r.basis);
    if (missing.length) throw new DomainError(`Für „verifiziert“ fehlen noch: ${missing.length} von 5 Kriterien.`);
  }
  if (r.status === "suspended" && r.active) throw new DomainError("Gesperrte Anbieter können nicht sichtbar sein.");
  const evidence = Object.fromEntries(Object.entries(r.evidence).filter(([k, v]) => v && r.basis.includes(k as never)));
  const updated = await tx
    .update(providers)
    .set({
      verificationStatus: r.status,
      verificationBasis: r.basis,
      verificationEvidence: evidence,
      verificationNote: r.note,
      active: r.active,
      isPartner: r.isPartner,
      lastReviewedAt: new Date(),
    })
    .where(eq(providers.id, providerId))
    .returning({ id: providers.id, companyId: providers.companyId })
    .catch(mapDbError);
  if (!updated.length) throw new DomainError("Anbieter nicht gefunden.");
  await writeAudit(tx, "provider.reviewed", updated[0]!.companyId, "provider", providerId, {
    status: r.status,
    active: r.active,
    partner: r.isPartner,
    criteria: r.basis.length,
  });
}

// ------------------------------------------------------------------ Import aus externer Quelle

export type ImportResult = { created: number; updated: number; issues: RecordIssue[] };

/** Importiert Datensätze einer Quelle; bestehende (gleiche Quelle + Referenz) werden aktualisiert. Nie automatisch sichtbar. */
export async function importProviders(tx: Tx, ctx: Ctx, source: ExternalProviderSource): Promise<ImportResult> {
  const { records, issues } = await source.fetchRecords();
  const [src] = await tx.select().from(dataSources).where(eq(dataSources.kind, source.kind));
  if (!src) throw new DomainError("Für diese Quelle ist kein Eintrag in den Datenquellen hinterlegt.");
  const cats = new Map((await tx.select({ id: serviceCategories.id, key: serviceCategories.key }).from(serviceCategories)).map((c) => [c.key, c.id]));
  let created = 0;
  let updated = 0;
  for (const rec of records) {
    const input: ProfileInput = {
      displayName: rec.displayName,
      description: rec.description,
      website: rec.website,
      contactEmail: rec.contactEmail,
      contactPhone: rec.contactPhone,
      services: rec.categoryKeys.map((k) => ({ categoryId: cats.get(k)!, projectTypes: [] })),
      regions: rec.countries.map((c) => ({ countryCode: c, region: rec.region, remotePossible: false })),
    };
    const [existing] = await tx
      .select({ id: providers.id })
      .from(providers)
      .where(and(eq(providers.dataSourceId, src.id), eq(providers.sourceReference, rec.sourceReference)));
    const id = await saveCuratedProvider(tx, ctx, input, existing?.id);
    await tx.update(providers).set({ sourceReference: rec.sourceReference, sourceUpdatedAt: new Date() }).where(eq(providers.id, id));
    if (existing) updated++;
    else created++;
  }
  await tx.update(dataSources).set({ lastSyncAt: new Date(), availabilityStatus: "ok" }).where(eq(dataSources.id, src.id));
  await writeAudit(tx, "provider.import", null, "data_source", src.id, { created, updated, issues: issues.length });
  return { created, updated, issues };
}

// ------------------------------------------------------------------ Abdeckung der Startbereiche

type CoverageRow = { key: string; total: number; visible: number; verified: number };

/** Wie viele Anbieter gibt es je Startbereich (inkl. Unterkategorien)? Für die Admin-Übersicht. */
export async function startAreaCoverage(tx: Tx, areas: readonly { key: string; label: string }[]) {
  const res = (await tx.execute(sql`
    select a.key,
           count(distinct p.id)::int as total,
           count(distinct p.id) filter (where p.active)::int as visible,
           count(distinct p.id) filter (where p.active and p.verification_status = 'verified')::int as verified
    from service_categories a
    left join service_categories c on c.id = a.id or c.parent_id = a.id
    left join provider_services ps on ps.service_category_id = c.id
    left join providers p on p.id = ps.provider_id
    where a.key in ${areas.map((x) => x.key)}
    group by a.key`)) as unknown;
  const list = (Array.isArray(res) ? res : (res as { rows: CoverageRow[] }).rows) as CoverageRow[];
  return areas.map((a) => {
    const r = list.find((x) => x.key === a.key);
    return { ...a, total: r?.total ?? 0, visible: r?.visible ?? 0, verified: r?.verified ?? 0 };
  });
}
