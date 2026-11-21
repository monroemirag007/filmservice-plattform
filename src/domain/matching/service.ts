import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/infra/db/context";
import {
  companies,
  inquiries,
  inquiryMessages,
  matches,
  projects,
  providers,
  requirements,
  serviceCategories,
  users,
} from "@/infra/db/schema";
import { writeAudit } from "@/domain/shared/audit";
import { DomainError } from "@/domain/shared/errors";
import { getProject } from "@/domain/projects/service";
import { getProvider, listProviders, type ProviderDetail } from "@/domain/providers/service";
import { ENGINE_VERSION, scoreProvider } from "./engine";
import { buildSnapshot, SHARE_FIELD_KEYS, type Snapshot } from "./share";

type Ctx = { userId: string };

/** E-Mail, die der Aufrufer verschickt (der Service selbst verschickt nichts – testbar, austauschbar). */
export type Notification = { to: string; subject: string; text: string };

export const INQUIRY_STATUS = {
  draft: "Entwurf",
  sent: "Gesendet",
  viewed: "Gesehen",
  accepted: "Angenommen",
  declined: "Abgelehnt",
  in_contact: "Im Kontakt",
  closed: "Abgeschlossen",
} as const;
export const OUTCOMES = { won: "Beauftragt", lost: "Nicht beauftragt", no_response: "Keine Antwort" } as const;

function mapDbError(err: unknown): never {
  const msg = err instanceof Error ? `${err.message} ${(err as { cause?: Error }).cause?.message ?? ""}` : "";
  if (msg.includes("immutable")) throw new DomainError("Freigegebene Angaben einer gesendeten Anfrage lassen sich nicht mehr ändern.");
  if (msg.includes("only respond") || msg.includes("only the provider")) throw new DomainError("Diese Aktion steht dir bei dieser Anfrage nicht zu.");
  if (msg.includes("row-level security") || msg.includes("permission denied")) throw new DomainError("Dafür fehlt dir die Berechtigung.");
  throw err;
}

// ------------------------------------------------------------------ Kandidaten

export type Candidate = {
  provider: ProviderDetail;
  score: number;
  reasons: string[];
  inquiry: { providerId: string; id: string; status: string } | null;
  shortlisted: boolean;
  reachable: boolean;
};

async function loadRequirement(tx: Tx, projectId: string, requirementId: string) {
  const [r] = await tx
    .select({
      id: requirements.id,
      title: requirements.title,
      description: requirements.description,
      status: requirements.status,
      categoryId: serviceCategories.id,
      categoryKey: serviceCategories.key,
      categoryName: serviceCategories.nameDe,
      parentCategoryId: serviceCategories.parentId,
    })
    .from(requirements)
    .leftJoin(serviceCategories, eq(serviceCategories.id, requirements.serviceCategoryId))
    .where(and(eq(requirements.id, requirementId), eq(requirements.projectId, projectId)));
  return r ?? null;
}

export async function findCandidates(tx: Tx, ctx: Ctx, projectId: string, requirementId: string) {
  const project = await getProject(tx, ctx, projectId);
  if (!project) throw new DomainError("Projekt nicht gefunden.");
  const requirement = await loadRequirement(tx, projectId, requirementId);
  if (!requirement) throw new DomainError("Anforderung nicht gefunden.");
  if (!requirement.categoryId) {
    return { project, requirement, candidates: [] as Candidate[], needsCategory: true };
  }
  const [parentKey] = requirement.parentCategoryId
    ? await tx.select({ key: serviceCategories.key }).from(serviceCategories).where(eq(serviceCategories.id, requirement.parentCategoryId))
    : [];
  // Kandidaten: aktive Anbieter mit der Leistung oder deren Oberbereich
  const pool = await listProviders(tx, { categoryKey: parentKey?.key ?? requirement.categoryKey! });
  const ids = pool.map((p) => p.id);
  const details = ids.length ? await Promise.all(ids.map((id) => getProvider(tx, id))) : [];
  const existing = ids.length
    ? await tx
        .select({ providerId: inquiries.providerId, id: inquiries.id, status: inquiries.status })
        .from(inquiries)
        .where(and(eq(inquiries.projectId, projectId), inArray(inquiries.providerId, ids)))
    : [];
  const shortlisted = await tx
    .select({ providerId: matches.providerId })
    .from(matches)
    .where(and(eq(matches.requirementId, requirementId), eq(matches.status, "shortlisted")));

  const candidates: Candidate[] = details
    .flatMap((d): Candidate[] => {
      if (!d) return [];
      const result = scoreProvider(
        { categoryId: requirement.categoryId!, parentCategoryId: requirement.parentCategoryId },
        { projectType: project.projectType, countries: project.countries },
        {
          verificationStatus: d.verificationStatus,
          sourceUpdatedAt: d.sourceUpdatedAt,
          services: d.services.map((s) => ({ categoryId: s.categoryId, projectTypes: s.projectTypes })),
          regions: d.regions,
        },
      );
      if (!result) return [];
      return [{
        provider: d,
        ...result,
        inquiry: existing.find((e) => e.providerId === d.id) ?? null,
        shortlisted: shortlisted.some((s) => s.providerId === d.id),
        reachable: Boolean(d.companyId || d.contactEmail),
      }];
    })
    .sort((a, b) => b.score - a.score || a.provider.displayName.localeCompare(b.provider.displayName, "de"));
  return { project, requirement, candidates, needsCategory: false };
}

async function upsertMatch(tx: Tx, projectId: string, requirementId: string, c: Candidate, categoryId: string, status: "shortlisted" | "contacted") {
  const [m] = await tx
    .insert(matches)
    .values({ projectId, requirementId, serviceCategoryId: categoryId, providerId: c.provider.id, score: c.score, reasons: c.reasons, status, engineVersion: ENGINE_VERSION })
    .onConflictDoUpdate({
      target: [matches.requirementId, matches.providerId],
      set: { score: c.score, reasons: c.reasons, status, engineVersion: ENGINE_VERSION },
    })
    .returning({ id: matches.id });
  return m!.id;
}

export async function toggleShortlist(tx: Tx, ctx: Ctx, projectId: string, requirementId: string, providerId: string) {
  const found = await findCandidates(tx, ctx, projectId, requirementId);
  if (!found.project.access.canEdit) throw new DomainError("Dafür fehlt dir die Berechtigung.");
  const c = found.candidates.find((x) => x.provider.id === providerId);
  if (!c) throw new DomainError("Dieser Anbieter passt nicht (mehr) zu der Anforderung.");
  if (c.shortlisted) {
    await tx.update(matches).set({ status: "suggested" }).where(and(eq(matches.requirementId, requirementId), eq(matches.providerId, providerId)));
  } else {
    await upsertMatch(tx, projectId, requirementId, c, found.requirement.categoryId!, "shortlisted").catch(mapDbError);
  }
}

// ------------------------------------------------------------------ Anfrage senden

export const sendInputSchema = z.object({
  projectId: z.uuid(),
  requirementId: z.uuid(),
  providerId: z.uuid(),
  fields: z.array(z.enum(SHARE_FIELD_KEYS)).default([]),
  message: z.string().trim().min(10, "Bitte schreib ein paar Sätze, worum es geht (mind. 10 Zeichen).").max(3000),
  confirmed: z.literal(true, { message: "Bitte bestätige, welche Angaben geteilt werden." }),
});

export async function sendInquiry(tx: Tx, ctx: Ctx, input: z.input<typeof sendInputSchema>, appUrl = "http://localhost:3000") {
  const data = sendInputSchema.parse(input);
  const found = await findCandidates(tx, ctx, data.projectId, data.requirementId);
  if (!found.project.access.canManage) throw new DomainError("Anfragen sendet die Projektleitung.");
  const c = found.candidates.find((x) => x.provider.id === data.providerId);
  if (!c) throw new DomainError("Dieser Anbieter passt nicht (mehr) zu der Anforderung.");
  if (c.inquiry && c.inquiry.status !== "closed") throw new DomainError("An diesen Anbieter läuft bereits eine Anfrage für dieses Projekt.");
  if (!c.reachable) throw new DomainError("Für diesen Anbieter ist kein Kontaktweg hinterlegt.");

  const [sender] = await tx.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, ctx.userId));
  const [company] = await tx.select({ name: companies.name }).from(companies).where(eq(companies.id, found.project.companyId));
  const snapshot = buildSnapshot(data.fields, found.project, found.requirement, { name: sender!.name, email: sender!.email, company: company!.name });

  const matchId = await upsertMatch(tx, data.projectId, data.requirementId, c, found.requirement.categoryId!, "contacted").catch(mapDbError);
  const id = crypto.randomUUID();
  await tx
    .insert(inquiries)
    .values({
      id,
      matchId,
      projectId: data.projectId,
      providerId: c.provider.id,
      senderUserId: ctx.userId,
      sharedFields: ["requirement", ...data.fields.filter((f) => f !== "requirement")],
      sharedSnapshot: snapshot,
      message: data.message,
      status: "sent",
      sentAt: new Date(),
    })
    .catch(mapDbError);
  if (found.requirement.status === "open") {
    await tx.update(requirements).set({ status: "in_progress" }).where(eq(requirements.id, data.requirementId));
  }
  await writeAudit(tx, "inquiry.sent", found.project.companyId, "inquiry", id, { provider: c.provider.id, fields: snapshot.fields.map((f) => f.key) });

  const notifications: Notification[] = [];
  if (c.provider.contactEmail) {
    notifications.push({
      to: c.provider.contactEmail,
      subject: `Neue Anfrage über Cinematic Sense: ${found.requirement.categoryName ?? found.requirement.title}`,
      text: snapshotText(snapshot, data.message) +
        (c.provider.companyId
          ? `\n\nAntworten: ${appUrl}/inquiries/${id}`
          : `\n\nBitte antworte direkt an ${snapshot.sender.email ?? "die anfragende Produktion"}. ` +
            `Du möchtest Anfragen künftig auf der Plattform erhalten? Registriere dich als Dienstleister: ${appUrl}/register`),
    });
  }
  return { id, notifications };
}

export function snapshotText(s: Snapshot, message: string | null): string {
  const lines = [
    `${s.sender.name} (${s.sender.company}) fragt an.`,
    "",
    ...s.fields.map((f) => `${f.label}: ${f.value}`),
    ...(s.sender.email ? [`Kontakt: ${s.sender.email}`] : []),
    "",
    message ?? "",
  ];
  return lines.join("\n").trim();
}

// ------------------------------------------------------------------ Lesen

export async function listInquiries(tx: Tx, scope: { projectId?: string; companyId?: string; providerCompanyId?: string }) {
  const conds = [];
  if (scope.projectId) conds.push(eq(inquiries.projectId, scope.projectId));
  if (scope.companyId) conds.push(eq(projects.companyId, scope.companyId));
  if (scope.providerCompanyId) {
    conds.push(eq(providers.companyId, scope.providerCompanyId));
    conds.push(ne(inquiries.status, "draft"));
  }
  const rows = await tx
    .select({
      id: inquiries.id,
      status: inquiries.status,
      outcome: inquiries.outcome,
      sentAt: inquiries.sentAt,
      respondedAt: inquiries.respondedAt,
      snapshot: inquiries.sharedSnapshot,
      providerName: providers.displayName,
      providerId: providers.id,
      projectTitle: projects.title, // nur für die Produktionsseite sichtbar (RLS)
      projectId: inquiries.projectId,
      unread: sql<number>`(select count(*)::int from inquiry_messages m where m.inquiry_id = inquiries.id)`,
    })
    .from(inquiries)
    .innerJoin(providers, eq(providers.id, inquiries.providerId))
    .leftJoin(projects, eq(projects.id, inquiries.projectId))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(inquiries.sentAt));
  return rows.map((r) => ({ ...r, snapshot: r.snapshot as unknown as Snapshot }));
}

export async function getInquiry(tx: Tx, ctx: Ctx, id: string) {
  const [row] = await tx
    .select({ inquiry: inquiries, providerName: providers.displayName, providerCompanyId: providers.companyId, projectTitle: projects.title })
    .from(inquiries)
    .innerJoin(providers, eq(providers.id, inquiries.providerId))
    .leftJoin(projects, eq(projects.id, inquiries.projectId))
    .where(eq(inquiries.id, id));
  if (!row) return null;
  const side: "project" | "provider" = row.projectTitle !== null ? "project" : "provider";
  const project = side === "project" ? await getProject(tx, ctx, row.inquiry.projectId) : null;
  const messages = await tx
    .select({ id: inquiryMessages.id, body: inquiryMessages.body, createdAt: inquiryMessages.createdAt, author: users.name, authorId: inquiryMessages.authorUserId })
    .from(inquiryMessages)
    .leftJoin(users, eq(users.id, inquiryMessages.authorUserId))
    .where(eq(inquiryMessages.inquiryId, id))
    .orderBy(inquiryMessages.createdAt);
  return {
    ...row.inquiry,
    snapshot: row.inquiry.sharedSnapshot as unknown as Snapshot,
    providerName: row.providerName,
    providerHasAccount: Boolean(row.providerCompanyId),
    projectTitle: row.projectTitle,
    side,
    canManage: side === "project" ? Boolean(project?.access.canManage) : true,
    messages,
  };
}
export type InquiryDetail = NonNullable<Awaited<ReturnType<typeof getInquiry>>>;

// ------------------------------------------------------------------ Antworten & Nachrichten

async function senderEmail(tx: Tx, inquiryId: string) {
  const [r] = await tx
    .select({ email: users.email })
    .from(inquiries)
    .innerJoin(users, eq(users.id, inquiries.senderUserId))
    .where(eq(inquiries.id, inquiryId));
  return r?.email ?? null;
}

export async function markViewed(tx: Tx, ctx: Ctx, id: string) {
  const i = await getInquiry(tx, ctx, id);
  if (i?.side === "provider" && i.status === "sent") {
    await tx.update(inquiries).set({ status: "viewed" }).where(eq(inquiries.id, id)).catch(mapDbError);
  }
}

export async function respond(tx: Tx, ctx: Ctx, id: string, decision: "accepted" | "declined", message: string | null, appUrl = "http://localhost:3000") {
  const i = await getInquiry(tx, ctx, id);
  if (!i || i.side !== "provider") throw new DomainError("Nur der angefragte Anbieter kann antworten.");
  if (!["sent", "viewed"].includes(i.status)) throw new DomainError("Diese Anfrage wurde bereits beantwortet.");
  await tx.update(inquiries).set({ status: decision, respondedAt: new Date() }).where(eq(inquiries.id, id)).catch(mapDbError);
  if (message?.trim()) await tx.insert(inquiryMessages).values({ inquiryId: id, authorUserId: ctx.userId, body: message.trim().slice(0, 3000) });
  await writeAudit(tx, `inquiry.${decision}`, null, "inquiry", id);
  const to = await senderEmail(tx, id);
  const notifications: Notification[] = to
    ? [{
        to,
        subject: `${i.providerName} hat Ihre Anfrage ${decision === "accepted" ? "angenommen" : "abgelehnt"}`,
        text: `${i.providerName} hat Ihre Anfrage ${decision === "accepted" ? "angenommen" : "abgelehnt"}.${message ? `\n\n„${message.trim()}“` : ""}\n\nZur Anfrage: ${appUrl}/inquiries/${id}`,
      }]
    : [];
  return { notifications };
}

export async function postMessage(tx: Tx, ctx: Ctx, id: string, body: string) {
  const text = z.string().trim().min(1, "Die Nachricht ist leer.").max(3000).parse(body);
  const i = await getInquiry(tx, ctx, id);
  if (!i) throw new DomainError("Anfrage nicht gefunden.");
  if (i.status === "closed" || i.status === "declined") throw new DomainError("Diese Anfrage ist beendet.");
  if (i.side === "provider" && !["accepted", "in_contact"].includes(i.status)) {
    throw new DomainError("Bitte nimm die Anfrage zuerst an oder lehne sie ab.");
  }
  await tx.insert(inquiryMessages).values({ inquiryId: id, authorUserId: ctx.userId, body: text }).catch(mapDbError);
  if (i.status === "accepted") await tx.update(inquiries).set({ status: "in_contact" }).where(eq(inquiries.id, id)).catch(mapDbError);
}

export const closeSchema = z.object({
  outcome: z.enum(["won", "lost", "no_response"]),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  comment: z.string().trim().max(1000).optional(),
});

export async function closeInquiry(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof closeSchema>) {
  const data = closeSchema.parse(input);
  const i = await getInquiry(tx, ctx, id);
  if (!i || i.side !== "project" || !i.canManage) throw new DomainError("Abschließen kann nur die Projektleitung.");
  if (i.status === "closed") throw new DomainError("Die Anfrage ist bereits abgeschlossen.");
  await tx
    .update(inquiries)
    .set({
      status: "closed",
      outcome: data.outcome,
      closedAt: new Date(),
      // Grundlage für Provisionen (R3 noch offen): nur beauftragte Vermittlungen
      commissionEligible: data.outcome === "won",
      customerFeedback: data.rating || data.comment ? { rating: data.rating, comment: data.comment || undefined } : null,
    })
    .where(eq(inquiries.id, id))
    .catch(mapDbError);
  await writeAudit(tx, "inquiry.closed", null, "inquiry", id, { outcome: data.outcome });
}

export async function openInquiryCount(tx: Tx, scope: { companyId?: string; providerCompanyId?: string }) {
  const rows = await listInquiries(tx, scope);
  return rows.filter((r) => r.status !== "closed" && r.status !== "declined").length;
}
