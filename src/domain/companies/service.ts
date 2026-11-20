import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/infra/db/context";
import { companies, companyInvitations, companyMemberships, users } from "@/infra/db/schema";
import { canChangeMember, canInviteWithRole, type CompanyRole } from "@/domain/access/policies";
import { generateToken, hashToken } from "@/domain/shared/tokens";

/** Fachliche Fehler, die dem Benutzer angezeigt werden dürfen. */
export class DomainError extends Error {}

export const INVITATION_TTL_DAYS = 7;

export const createCompanySchema = z.object({
  kind: z.enum(["production", "provider"]),
  name: z.string().trim().min(2, "Bitte einen Firmennamen angeben").max(200),
  country: z
    .string()
    .trim()
    .length(2, "Bitte ein Land auswählen")
    .transform((c) => c.toUpperCase()),
});

export async function createCompany(tx: Tx, input: z.input<typeof createCompanySchema>): Promise<string> {
  const data = createCompanySchema.parse(input);
  const rows = await tx.execute<{ id: string }>(
    sql`select app.create_company(${data.kind}, ${data.name}, ${data.country}) as id`,
  );
  const id = rows[0]?.id;
  if (!id) throw new Error("Firma konnte nicht angelegt werden");
  return id;
}

export type MyCompany = { id: string; name: string; kind: string; role: CompanyRole };

export async function listMyCompanies(tx: Tx, userId: string): Promise<MyCompany[]> {
  return tx
    .select({ id: companies.id, name: companies.name, kind: companies.kind, role: companyMemberships.role })
    .from(companyMemberships)
    .innerJoin(companies, eq(companies.id, companyMemberships.companyId))
    .where(and(eq(companyMemberships.userId, userId), sql`${companyMemberships.acceptedAt} is not null`))
    .orderBy(asc(companies.name));
}

export async function listMembers(tx: Tx, companyId: string) {
  return tx
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      role: companyMemberships.role,
      acceptedAt: companyMemberships.acceptedAt,
    })
    .from(companyMemberships)
    .innerJoin(users, eq(users.id, companyMemberships.userId))
    .where(eq(companyMemberships.companyId, companyId))
    .orderBy(asc(users.name));
}

export async function listOpenInvitations(tx: Tx, companyId: string) {
  return tx
    .select({
      id: companyInvitations.id,
      email: companyInvitations.email,
      role: companyInvitations.role,
      expiresAt: companyInvitations.expiresAt,
    })
    .from(companyInvitations)
    .where(
      and(
        eq(companyInvitations.companyId, companyId),
        isNull(companyInvitations.acceptedAt),
        isNull(companyInvitations.revokedAt),
        sql`${companyInvitations.expiresAt} > now()`,
      ),
    )
    .orderBy(desc(companyInvitations.createdAt));
}

export const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Bitte eine gültige E-Mail-Adresse angeben")),
  role: z.enum(["admin", "member"]),
});

/** Legt eine Einladung an und gibt das Klartext-Token zurück (nur zum Versand, wird nicht gespeichert). */
export async function inviteMember(
  tx: Tx,
  args: { companyId: string; actorId: string; actorRole: CompanyRole; input: z.input<typeof inviteSchema> },
): Promise<{ token: string; invitationId: string }> {
  const { email, role } = inviteSchema.parse(args.input);
  if (!canInviteWithRole(args.actorRole, role)) {
    throw new DomainError("Du darfst keine Einladung mit dieser Rolle aussprechen.");
  }
  const alreadyMember = await tx
    .select({ id: users.id })
    .from(companyMemberships)
    .innerJoin(users, eq(users.id, companyMemberships.userId))
    .where(and(eq(companyMemberships.companyId, args.companyId), sql`lower(${users.email}) = ${email}`));
  if (alreadyMember.length) throw new DomainError("Diese Person ist bereits Mitglied.");

  // Offene Einladungen an dieselbe Adresse ersetzen
  await tx
    .update(companyInvitations)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(companyInvitations.companyId, args.companyId),
        eq(companyInvitations.email, email),
        isNull(companyInvitations.acceptedAt),
        isNull(companyInvitations.revokedAt),
      ),
    );

  const token = generateToken();
  const invitationId = crypto.randomUUID();
  await tx.insert(companyInvitations).values({
    id: invitationId,
    companyId: args.companyId,
    email,
    role,
    tokenHash: hashToken(token),
    invitedBy: args.actorId,
    expiresAt: new Date(Date.now() + INVITATION_TTL_DAYS * 24 * 3600 * 1000),
  });
  await writeAudit(tx, "company.member_invited", args.companyId, "company_invitation", invitationId, { role });
  return { token, invitationId };
}

export async function revokeInvitation(tx: Tx, companyId: string, invitationId: string) {
  await tx
    .update(companyInvitations)
    .set({ revokedAt: new Date() })
    .where(and(eq(companyInvitations.id, invitationId), eq(companyInvitations.companyId, companyId)));
  await writeAudit(tx, "company.invitation_revoked", companyId, "company_invitation", invitationId);
}

export async function acceptInvitation(tx: Tx, token: string): Promise<string> {
  try {
    const rows = await tx.execute<{ company_id: string }>(
      sql`select app.accept_invitation(${hashToken(token)}) as company_id`,
    );
    return rows[0]!.company_id;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("another e-mail")) {
      throw new DomainError("Diese Einladung gilt für eine andere E-Mail-Adresse.");
    }
    if (msg.includes("invalid or expired")) {
      throw new DomainError("Die Einladung ist ungültig oder abgelaufen.");
    }
    throw err;
  }
}

export async function changeMemberRole(
  tx: Tx,
  args: { companyId: string; actorRole: CompanyRole; targetUserId: string; targetRole: CompanyRole; newRole: CompanyRole },
) {
  if (!canChangeMember(args.actorRole, args.targetRole, args.newRole)) {
    throw new DomainError("Diese Rollenänderung ist nicht erlaubt.");
  }
  await tx
    .update(companyMemberships)
    .set({ role: args.newRole })
    .where(and(eq(companyMemberships.companyId, args.companyId), eq(companyMemberships.userId, args.targetUserId)));
  await writeAudit(tx, "company.member_role_changed", args.companyId, "user", args.targetUserId, {
    from: args.targetRole,
    to: args.newRole,
  });
}

export async function removeMember(
  tx: Tx,
  args: { companyId: string; actorRole: CompanyRole; targetUserId: string; targetRole: CompanyRole },
) {
  if (!canChangeMember(args.actorRole, args.targetRole)) {
    throw new DomainError("Dieses Mitglied kann nicht entfernt werden.");
  }
  await tx
    .delete(companyMemberships)
    .where(and(eq(companyMemberships.companyId, args.companyId), eq(companyMemberships.userId, args.targetUserId)));
  await writeAudit(tx, "company.member_removed", args.companyId, "user", args.targetUserId);
}

export async function writeAudit(
  tx: Tx,
  action: string,
  companyId: string | null,
  entityType: string | null,
  entityId: string | null,
  metadata: Record<string, unknown> = {},
) {
  await tx.execute(
    sql`select app.write_audit(${action}, ${companyId}::uuid, ${entityType}, ${entityId}::uuid, ${JSON.stringify(metadata)}::jsonb)`,
  );
}
