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
  date,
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

// ---------------------------------------------------------------- Projekte (Phase 3)
export const projects = pgTable("projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  companyId: uuid("company_id").notNull(),
  title: text("title").notNull(),
  projectType: text("project_type").notNull(),
  genres: text("genres").array().notNull(),
  currentPhaseId: uuid("current_phase_id"),
  status: text("status", { enum: ["active", "on_hold", "completed", "deletion_pending"] }).notNull().default("active"),
  plannedStart: date("planned_start", { mode: "string" }),
  plannedEnd: date("planned_end", { mode: "string" }),
  budgetBand: text("budget_band").notNull(),
  distributionChannels: text("distribution_channels").array().notNull(),
  description: text("description"),
  createdBy: uuid("created_by"),
  completedAt: ts("completed_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const projectCountries = pgTable(
  "project_countries",
  {
    projectId: uuid("project_id").notNull(),
    countryCode: char("country_code", { length: 2 }).notNull(),
    role: text("role", { enum: ["primary", "coproduction", "shooting"] }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.countryCode, t.role] })],
);

export const projectLocations = pgTable("project_locations", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id").notNull(),
  countryCode: char("country_code", { length: 2 }).notNull(),
  region: text("region"),
  city: text("city"),
  description: text("description"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const projectMembers = pgTable(
  "project_members",
  {
    projectId: uuid("project_id").notNull(),
    userId: uuid("user_id").notNull(),
    projectRole: text("project_role", { enum: ["lead", "editor", "viewer"] }).notNull(),
    canViewFinancials: boolean("can_view_financials").notNull().default(false),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.userId] })],
);

export const projectFinancials = pgTable("project_financials", {
  projectId: uuid("project_id").primaryKey(),
  budgetTotalEnc: text("budget_total_enc"),
  currency: char("currency", { length: 3 }).notNull(),
  financingStatus: text("financing_status", { enum: ["open", "partial", "secured"] }).notNull().default("open"),
  fundingSummaryEnc: text("funding_summary_enc"),
  budgetOverviewEnc: text("budget_overview_enc"),
  updatedBy: uuid("updated_by"),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const projectPhaseHistory = pgTable("project_phase_history", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id").notNull(),
  phaseId: uuid("phase_id").notNull(),
  enteredAt: ts("entered_at").notNull(),
  leftAt: ts("left_at"),
  enteredBy: uuid("entered_by"),
});

// ---------------------------------------------------------------- Bedarfe (Phase 4)
export const needRules = pgTable("need_rules", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: text("key").notNull(),
  name: text("name").notNull(),
  conditions: jsonb("conditions").$type<unknown>().notNull(),
  serviceCategoryId: uuid("service_category_id").notNull(),
  phaseId: uuid("phase_id"),
  priority: smallint("priority").notNull(),
  rationaleDe: text("rationale_de").notNull(),
  rationaleEn: text("rationale_en"),
  version: integer("version").notNull(),
  active: boolean("active").notNull(),
  updatedBy: uuid("updated_by"),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const requirements = pgTable("requirements", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id").notNull(),
  phaseId: uuid("phase_id"),
  kind: text("kind", { enum: ["task", "requirement"] }).notNull().default("requirement"),
  title: text("title").notNull(),
  description: text("description"),
  status: text("status", { enum: ["suggested", "open", "in_progress", "done", "dismissed"] }).notNull().default("open"),
  dueDate: date("due_date", { mode: "string" }),
  serviceCategoryId: uuid("service_category_id"),
  origin: text("origin", { enum: ["manual", "rule", "ai"] }).notNull().default("manual"),
  ruleId: uuid("rule_id"),
  ruleVersion: integer("rule_version"),
  assigneeUserId: uuid("assignee_user_id"),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

// ---------------------------------------------------------------- Anbieter (Phase 5)
export const dataSources = pgTable("data_sources", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  kind: text("kind", { enum: ["self_service", "curated", "partner_api", "public_register"] }).notNull(),
  originDescription: text("origin_description").notNull(),
  usageRights: text("usage_rights").notNull(),
  licenseUrl: text("license_url"),
  interfaceType: text("interface_type").notNull(),
  lastSyncAt: ts("last_sync_at"),
  availabilityStatus: text("availability_status").notNull(),
});

export const providers = pgTable("providers", {
  id: uuid("id").primaryKey().defaultRandom(),
  companyId: uuid("company_id"),
  displayName: text("display_name").notNull(),
  description: text("description"),
  website: text("website"),
  contactEmail: text("contact_email"),
  contactPhone: text("contact_phone"),
  contactFormUrl: text("contact_form_url"),
  verificationStatus: text("verification_status", { enum: ["unverified", "pending", "verified", "suspended"] }).notNull().default("unverified"),
  verifiedAt: ts("verified_at"),
  verifiedBy: uuid("verified_by"),
  verificationBasis: text("verification_basis").array().notNull().default([]),
  verificationEvidence: jsonb("verification_evidence").$type<Record<string, string>>().notNull().default({}),
  verificationNote: text("verification_note"),
  lastReviewedAt: ts("last_reviewed_at"),
  managedBy: text("managed_by", { enum: ["self", "admin", "external"] }).notNull().default("admin"),
  dataSourceId: uuid("data_source_id").notNull(),
  sourceReference: text("source_reference"),
  sourceUpdatedAt: ts("source_updated_at"),
  isPartner: boolean("is_partner").notNull().default(false),
  active: boolean("active").notNull().default(true),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const providerServices = pgTable(
  "provider_services",
  {
    providerId: uuid("provider_id").notNull(),
    serviceCategoryId: uuid("service_category_id").notNull(),
    specializationNote: text("specialization_note"),
    projectTypes: text("project_types").array().notNull().default([]),
  },
  (t) => [primaryKey({ columns: [t.providerId, t.serviceCategoryId] })],
);

export const providerRegions = pgTable("provider_regions", {
  id: uuid("id").primaryKey().defaultRandom(),
  providerId: uuid("provider_id").notNull(),
  countryCode: char("country_code", { length: 2 }).notNull(),
  region: text("region"),
  remotePossible: boolean("remote_possible").notNull().default(false),
});

export const providerQualifications = pgTable("provider_qualifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  providerId: uuid("provider_id").notNull(),
  title: text("title").notNull(),
  issuer: text("issuer"),
  validUntil: date("valid_until", { mode: "string" }),
  evidenceUrl: text("evidence_url"),
});

// ---------------------------------------------------------------- Vermittlung (Phase 6)
export const matches = pgTable("matches", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id").notNull(),
  requirementId: uuid("requirement_id").notNull(),
  serviceCategoryId: uuid("service_category_id").notNull(),
  providerId: uuid("provider_id").notNull(),
  score: smallint("score").notNull(),
  reasons: jsonb("reasons").$type<string[]>().notNull().default([]),
  status: text("status", { enum: ["suggested", "shortlisted", "dismissed", "contacted"] }).notNull().default("suggested"),
  engineVersion: text("engine_version").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const inquiries = pgTable("inquiries", {
  id: uuid("id").primaryKey().defaultRandom(),
  matchId: uuid("match_id"),
  projectId: uuid("project_id").notNull(),
  providerId: uuid("provider_id").notNull(),
  senderUserId: uuid("sender_user_id"),
  sharedFields: text("shared_fields").array().notNull().default([]),
  sharedSnapshot: jsonb("shared_snapshot").$type<Record<string, unknown>>().notNull().default({}),
  message: text("message"),
  status: text("status", { enum: ["draft", "sent", "viewed", "accepted", "declined", "in_contact", "closed"] }).notNull().default("draft"),
  outcome: text("outcome", { enum: ["won", "lost", "no_response"] }),
  sentAt: ts("sent_at"),
  respondedAt: ts("responded_at"),
  closedAt: ts("closed_at"),
  commissionEligible: boolean("commission_eligible").notNull().default(false),
  customerFeedback: jsonb("customer_feedback").$type<{ rating?: number; comment?: string } | null>(),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const inquiryMessages = pgTable("inquiry_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  inquiryId: uuid("inquiry_id").notNull(),
  authorUserId: uuid("author_user_id"),
  body: text("body").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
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
