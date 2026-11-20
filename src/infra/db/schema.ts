/**
 * Typisierte Abbildung der Tabellen für Drizzle.
 *
 * Quelle der Wahrheit ist das SQL in db/migrations. Dieses Modul spiegelt nur die Tabellen,
 * die die Anwendung bereits nutzt; weitere Tabellen kommen in der Phase dazu, in der sie
 * gebraucht werden. tests/schema-drift.test.ts prüft, dass jede hier deklarierte Spalte
 * in der migrierten Datenbank existiert.
 *
 * Die Property-Namen der Auth-Tabellen (emailVerified, userId, …) folgen den Feldnamen
 * von Better Auth; die Spaltennamen sind snake_case.
 */
import {
  bigint,
  boolean,
  char,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

// ---------------------------------------------------------------- Auth
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  name: text("name").notNull(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  locale: text("locale").notNull().default("de"),
  isPlatformAdmin: boolean("is_platform_admin").notNull().default(false),
  twoFactorEnabled: boolean("two_factor_enabled").notNull().default(false),
  lastLoginAt: ts("last_login_at"),
  deletedAt: ts("deleted_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  token: text("token").notNull(),
  expiresAt: ts("expires_at").notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const accounts = pgTable("accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: ts("access_token_expires_at"),
  refreshTokenExpiresAt: ts("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const verifications = pgTable("verifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: ts("expires_at").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const twoFactors = pgTable("two_factors", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  secret: text("secret").notNull(),
  backupCodes: text("backup_codes").notNull(),
  verified: boolean("verified").notNull().default(true),
  failedVerificationCount: integer("failed_verification_count").notNull().default(0),
  lockedUntil: ts("locked_until"),
});

export const rateLimits = pgTable("rate_limits", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: text("key").notNull(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

// ---------------------------------------------------------------- Unternehmen
export const companies = pgTable("companies", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: text("kind", { enum: ["production", "provider", "partner"] }).notNull(),
  name: text("name").notNull(),
  legalName: text("legal_name"),
  country: char("country", { length: 2 }).notNull(),
  vatId: text("vat_id"),
  website: text("website"),
  status: text("status", { enum: ["active", "suspended", "deletion_pending"] }).notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const companyMemberships = pgTable(
  "company_memberships",
  {
    companyId: uuid("company_id").notNull(),
    userId: uuid("user_id").notNull(),
    role: text("role", { enum: ["owner", "admin", "member"] }).notNull(),
    invitedBy: uuid("invited_by"),
    acceptedAt: ts("accepted_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.companyId, t.userId] })],
);

export const companyInvitations = pgTable("company_invitations", {
  id: uuid("id").primaryKey().defaultRandom(),
  companyId: uuid("company_id").notNull(),
  email: text("email").notNull(),
  role: text("role", { enum: ["admin", "member"] }).notNull(),
  tokenHash: text("token_hash").notNull(),
  invitedBy: uuid("invited_by"),
  expiresAt: ts("expires_at").notNull(),
  acceptedAt: ts("accepted_at"),
  revokedAt: ts("revoked_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const plans = pgTable("plans", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: text("key", { enum: ["free", "premium", "business"] }).notNull(),
  name: text("name").notNull(),
  priceCents: bigint("price_cents", { mode: "number" }).notNull(),
  currency: char("currency", { length: 3 }).notNull(),
  features: jsonb("features").$type<Record<string, unknown>>().notNull(),
});

export const companySubscriptions = pgTable("company_subscriptions", {
  companyId: uuid("company_id").primaryKey(),
  planId: uuid("plan_id").notNull(),
  status: text("status").notNull(),
  periodStart: ts("period_start"),
  periodEnd: ts("period_end"),
});

// ---------------------------------------------------------------- Referenzdaten
export const productionPhases = pgTable("production_phases", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: text("key").notNull(),
  sortOrder: smallint("sort_order").notNull(),
  nameDe: text("name_de").notNull(),
  nameEn: text("name_en").notNull(),
});

export const serviceCategories = pgTable("service_categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: text("key").notNull(),
  parentId: uuid("parent_id"),
  nameDe: text("name_de").notNull(),
  nameEn: text("name_en").notNull(),
  description: text("description"),
  active: boolean("active").notNull(),
  sortOrder: smallint("sort_order").notNull(),
});

// ---------------------------------------------------------------- Audit
export const auditLog = pgTable("audit_log", {
  id: bigint("id", { mode: "number" }).primaryKey(),
  occurredAt: ts("occurred_at").notNull(),
  actorUserId: uuid("actor_user_id"),
  companyId: uuid("company_id"),
  action: text("action").notNull(),
  entityType: text("entity_type"),
  entityId: uuid("entity_id"),
  ipHash: text("ip_hash"),
  userAgentHash: text("user_agent_hash"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull(),
});

/** Tabellen, die Better Auth über den Drizzle-Adapter nutzt (Schlüssel = modelName). */
export const authSchema = { users, sessions, accounts, verifications, twoFactors, rateLimits };
