-- 0001_core_schema.sql
-- Kernschema der Plattform. Reines Standard-PostgreSQL (>= 13), keine Supabase-spezifischen Objekte.
-- Konventionen: uuid-PKs, timestamptz, Geld in Cent (bigint), Aufzählungen als text + CHECK.

create schema if not exists app;

-- ---------------------------------------------------------------------------
-- Hilfsfunktion: updated_at automatisch pflegen
-- ---------------------------------------------------------------------------
create or replace function app.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ===========================================================================
-- A. USERS & AUTH (von Better Auth genutzt; Zugriff nur serverseitig, ohne RLS)
-- ===========================================================================
create table users (
  id                 uuid primary key default gen_random_uuid(),
  email              text not null,
  name               text not null,
  email_verified     boolean not null default false,
  image              text,
  locale             text not null default 'de' check (locale in ('de', 'en')),
  is_platform_admin  boolean not null default false,
  two_factor_enabled boolean not null default false,
  last_login_at      timestamptz,
  deleted_at         timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create unique index users_email_lower_uq on users (lower(email));

create table sessions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  token       text not null unique,
  expires_at  timestamptz not null,
  ip_address  text,
  user_agent  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index sessions_user_idx on sessions (user_id);

create table accounts (
  id                        uuid primary key default gen_random_uuid(),
  user_id                   uuid not null references users(id) on delete cascade,
  account_id                text not null,
  provider_id               text not null,
  access_token              text,
  refresh_token             text,
  id_token                  text,
  access_token_expires_at   timestamptz,
  refresh_token_expires_at  timestamptz,
  scope                     text,
  password                  text,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);
create index accounts_user_idx on accounts (user_id);

create table verifications (
  id          uuid primary key default gen_random_uuid(),
  identifier  text not null,
  value       text not null,
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index verifications_identifier_idx on verifications (identifier);

create table two_factors (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references users(id) on delete cascade,
  secret        text not null,
  backup_codes  text not null
);
create index two_factors_user_idx on two_factors (user_id);

create table rate_limits (
  id            uuid primary key default gen_random_uuid(),
  key           text not null unique,
  count         integer not null,
  last_request  bigint not null
);

-- ===========================================================================
-- B. COMPANIES
-- ===========================================================================
create table companies (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('production', 'provider', 'partner')),
  name        text not null,
  legal_name  text,
  country     char(2) not null,
  vat_id      text,
  website     text,
  status      text not null default 'active' check (status in ('active', 'suspended', 'deletion_pending')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table company_memberships (
  company_id   uuid not null references companies(id) on delete cascade,
  user_id      uuid not null references users(id) on delete cascade,
  role         text not null check (role in ('owner', 'admin', 'member')),
  invited_by   uuid references users(id) on delete set null,
  accepted_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (company_id, user_id)
);
create index company_memberships_user_idx on company_memberships (user_id);

create table company_invitations (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references companies(id) on delete cascade,
  email        text not null,
  role         text not null check (role in ('admin', 'member')),
  token_hash   text not null unique,        -- SHA-256 des Einladungstokens, Klartext nie gespeichert
  invited_by   uuid references users(id) on delete set null,
  expires_at   timestamptz not null,
  accepted_at  timestamptz,
  revoked_at   timestamptz,
  created_at   timestamptz not null default now()
);
create index company_invitations_company_idx on company_invitations (company_id);

create table plans (
  id           uuid primary key default gen_random_uuid(),
  key          text not null unique check (key in ('free', 'premium', 'business')),
  name         text not null,
  price_cents  bigint not null default 0,
  currency     char(3) not null default 'EUR',
  features     jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table company_subscriptions (
  company_id            uuid primary key references companies(id) on delete cascade,
  plan_id               uuid not null references plans(id),
  status                text not null default 'active' check (status in ('active', 'trialing', 'past_due', 'canceled')),
  period_start          timestamptz,
  period_end            timestamptz,
  external_billing_ref  text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- ===========================================================================
-- C./D. PROJECTS & PRODUCTION_PHASES
-- ===========================================================================
create table production_phases (
  id          uuid primary key default gen_random_uuid(),
  key         text not null unique check (key in ('development', 'financing', 'pre_production', 'production', 'post_production', 'distribution')),
  sort_order  smallint not null unique,
  name_de     text not null,
  name_en     text not null
);

create table projects (
  id                uuid primary key default gen_random_uuid(),
  company_id        uuid not null references companies(id) on delete cascade,
  title             text not null,
  project_type      text not null check (project_type in ('feature', 'documentary', 'series', 'short', 'commercial', 'music_video', 'other')),
  genre             text,
  current_phase_id  uuid references production_phases(id),
  status            text not null default 'active' check (status in ('active', 'on_hold', 'completed', 'deletion_pending')),
  planned_start     date,
  planned_end       date,
  budget_band       text check (budget_band in ('lt_100k', '100k_500k', '500k_1m', '1m_5m', 'gt_5m')),
  description       text,
  created_by        uuid references users(id) on delete set null,
  completed_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (planned_end is null or planned_start is null or planned_end >= planned_start)
);
create index projects_company_idx on projects (company_id);

create table project_countries (
  project_id    uuid not null references projects(id) on delete cascade,
  country_code  char(2) not null,
  role          text not null default 'shooting' check (role in ('primary', 'coproduction', 'shooting')),
  primary key (project_id, country_code, role)
);

create table project_locations (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references projects(id) on delete cascade,
  country_code  char(2) not null,
  region        text,
  city          text,
  description   text,
  created_at    timestamptz not null default now()
);
create index project_locations_project_idx on project_locations (project_id);

create table project_members (
  project_id           uuid not null references projects(id) on delete cascade,
  user_id              uuid not null references users(id) on delete cascade,
  project_role         text not null check (project_role in ('lead', 'editor', 'viewer')),
  can_view_financials  boolean not null default false,
  created_at           timestamptz not null default now(),
  primary key (project_id, user_id)
);
create index project_members_user_idx on project_members (user_id);

-- Vertrauliche Finanzdaten, 1:1 zum Projekt. *_enc = anwendungsseitig verschlüsselt (AES-256-GCM).
create table project_financials (
  project_id            uuid primary key references projects(id) on delete cascade,
  budget_total_cents    bigint check (budget_total_cents is null or budget_total_cents >= 0),
  currency              char(3) not null default 'EUR',
  financing_status      text not null default 'open' check (financing_status in ('open', 'partial', 'secured')),
  funding_summary_enc   text,
  budget_overview_enc   text,
  updated_by            uuid references users(id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create table project_phase_history (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects(id) on delete cascade,
  phase_id    uuid not null references production_phases(id),
  entered_at  timestamptz not null default now(),
  left_at     timestamptz,
  entered_by  uuid references users(id) on delete set null
);
create index project_phase_history_project_idx on project_phase_history (project_id);

-- ===========================================================================
-- F. SERVICES & REGELWERK
-- ===========================================================================
create table service_categories (
  id           uuid primary key default gen_random_uuid(),
  key          text not null unique,
  parent_id    uuid references service_categories(id),
  name_de      text not null,
  name_en      text not null,
  description  text,
  active       boolean not null default true,
  sort_order   smallint not null default 0
);

create table need_rules (
  id                   uuid primary key default gen_random_uuid(),
  key                  text not null unique,
  name                 text not null,
  conditions           jsonb not null default '{}'::jsonb,
  service_category_id  uuid not null references service_categories(id),
  phase_id             uuid references production_phases(id),
  priority             smallint not null default 2 check (priority between 1 and 3),
  rationale_de         text not null,
  rationale_en         text,
  version              integer not null default 1,
  active               boolean not null default true,
  updated_by           uuid references users(id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

-- ===========================================================================
-- E. TASKS_AND_REQUIREMENTS
-- ===========================================================================
create table requirements (
  id                   uuid primary key default gen_random_uuid(),
  project_id           uuid not null references projects(id) on delete cascade,
  phase_id             uuid references production_phases(id),
  kind                 text not null default 'requirement' check (kind in ('task', 'requirement')),
  title                text not null,
  description          text,
  status               text not null default 'open' check (status in ('suggested', 'open', 'in_progress', 'done', 'dismissed')),
  due_date             date,
  service_category_id  uuid references service_categories(id),
  origin               text not null default 'manual' check (origin in ('manual', 'rule', 'ai')),
  rule_id              uuid references need_rules(id) on delete set null,
  rule_version         integer,
  assignee_user_id     uuid references users(id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index requirements_project_idx on requirements (project_id);

-- ===========================================================================
-- G. PROVIDERS & DATENQUELLEN
-- ===========================================================================
create table data_sources (
  id                   uuid primary key default gen_random_uuid(),
  name                 text not null,
  kind                 text not null check (kind in ('self_service', 'curated', 'partner_api', 'public_register')),
  origin_description   text not null,
  usage_rights         text not null,
  license_url          text,
  interface_type       text not null check (interface_type in ('manual', 'rest', 'csv_feed', 'other')),
  sync_interval        interval,
  last_sync_at         timestamptz,
  availability_status  text not null default 'ok' check (availability_status in ('ok', 'degraded', 'down', 'disabled')),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create table providers (
  id                   uuid primary key default gen_random_uuid(),
  company_id           uuid references companies(id) on delete set null,
  display_name         text not null,
  description          text,
  website              text,
  contact_email        text,
  contact_phone        text,
  contact_form_url     text,
  verification_status  text not null default 'unverified' check (verification_status in ('unverified', 'pending', 'verified', 'suspended')),
  verified_at          timestamptz,
  managed_by           text not null default 'admin' check (managed_by in ('self', 'admin', 'external')),
  data_source_id       uuid not null references data_sources(id),
  source_reference     text,
  source_updated_at    timestamptz,
  is_partner           boolean not null default false,
  active               boolean not null default true,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index providers_company_idx on providers (company_id);

create table provider_services (
  provider_id          uuid not null references providers(id) on delete cascade,
  service_category_id  uuid not null references service_categories(id),
  specialization_note  text,
  project_types        text[] not null default '{}',
  primary key (provider_id, service_category_id)
);

create table provider_regions (
  id               uuid primary key default gen_random_uuid(),
  provider_id      uuid not null references providers(id) on delete cascade,
  country_code     char(2) not null,
  region           text,
  remote_possible  boolean not null default false
);
create index provider_regions_provider_idx on provider_regions (provider_id);

create table provider_qualifications (
  id            uuid primary key default gen_random_uuid(),
  provider_id   uuid not null references providers(id) on delete cascade,
  title         text not null,
  issuer        text,
  valid_until   date,
  evidence_url  text
);

-- ===========================================================================
-- H. MATCHES & VERMITTLUNG
-- ===========================================================================
create table matches (
  id                   uuid primary key default gen_random_uuid(),
  project_id           uuid not null references projects(id) on delete cascade,
  requirement_id       uuid not null references requirements(id) on delete cascade,
  service_category_id  uuid not null references service_categories(id),
  provider_id          uuid not null references providers(id) on delete cascade,
  score                smallint not null check (score between 0 and 100),
  reasons              jsonb not null default '[]'::jsonb,
  status               text not null default 'suggested' check (status in ('suggested', 'shortlisted', 'dismissed', 'contacted')),
  engine_version       text not null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (requirement_id, provider_id)
);
create index matches_project_idx on matches (project_id);

create table inquiries (
  id                   uuid primary key default gen_random_uuid(),
  match_id             uuid unique references matches(id) on delete set null,
  project_id           uuid not null references projects(id) on delete cascade,
  provider_id          uuid not null references providers(id) on delete cascade,
  sender_user_id       uuid references users(id) on delete set null,
  shared_fields        text[] not null default '{}',
  shared_snapshot      jsonb not null default '{}'::jsonb,
  message              text,
  status               text not null default 'draft' check (status in ('draft', 'sent', 'viewed', 'accepted', 'declined', 'in_contact', 'closed')),
  outcome              text check (outcome in ('won', 'lost', 'no_response')),
  sent_at              timestamptz,
  responded_at         timestamptz,
  closed_at            timestamptz,
  commission_eligible  boolean not null default false,
  customer_feedback    jsonb,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index inquiries_project_idx on inquiries (project_id);
create index inquiries_provider_idx on inquiries (provider_id);

create table inquiry_messages (
  id              uuid primary key default gen_random_uuid(),
  inquiry_id      uuid not null references inquiries(id) on delete cascade,
  author_user_id  uuid references users(id) on delete set null,
  body            text not null,
  created_at      timestamptz not null default now()
);
create index inquiry_messages_inquiry_idx on inquiry_messages (inquiry_id);

-- Nur Metadaten; die Datei selbst liegt im Objektspeicher (storage_key).
create table files (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references projects(id) on delete cascade,
  inquiry_id   uuid references inquiries(id) on delete cascade,
  storage_key  text not null unique,
  filename     text not null,
  mime_type    text not null,
  size_bytes   bigint not null check (size_bytes >= 0),
  sha256       text not null,
  uploaded_by  uuid references users(id) on delete set null,
  expires_at   timestamptz,
  deleted_at   timestamptz,
  created_at   timestamptz not null default now()
);
create index files_project_idx on files (project_id);

-- ===========================================================================
-- I. DATA_EXPORTS, LÖSCHUNG, AUDIT
-- ===========================================================================
create table data_exports (
  id                   uuid primary key default gen_random_uuid(),
  project_id           uuid not null references projects(id) on delete cascade,
  requested_by         uuid references users(id) on delete set null,
  formats              text[] not null default '{json,csv}',
  status               text not null default 'queued' check (status in ('queued', 'running', 'ready', 'downloaded', 'expired', 'failed')),
  storage_key          text,
  sha256               text,
  completeness_report  jsonb,
  completed_at         timestamptz,
  downloaded_at        timestamptz,
  expires_at           timestamptz,
  created_at           timestamptz not null default now()
);
create index data_exports_project_idx on data_exports (project_id);

-- Bewusst OHNE Fremdschlüssel auf projects/companies: der Nachweis überlebt die Löschung
-- und enthält keine Inhaltsdaten.
create table deletion_requests (
  id                  uuid primary key default gen_random_uuid(),
  scope               text not null check (scope in ('project', 'company', 'user')),
  subject_id          uuid not null,
  company_id          uuid,
  requested_by        uuid,
  status              text not null default 'requested' check (status in ('requested', 'grace_period', 'executing', 'completed', 'canceled', 'blocked_retention')),
  scheduled_for       timestamptz,
  executed_at         timestamptz,
  backup_purge_after  timestamptz,
  evidence            jsonb,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index deletion_requests_subject_idx on deletion_requests (subject_id);

create table audit_log (
  id               bigint generated always as identity primary key,
  occurred_at      timestamptz not null default now(),
  actor_user_id    uuid,
  company_id       uuid,
  action           text not null,
  entity_type      text,
  entity_id        uuid,
  ip_hash          text,
  user_agent_hash  text,
  metadata         jsonb not null default '{}'::jsonb
);
create index audit_log_company_time_idx on audit_log (company_id, occurred_at desc);
create index audit_log_actor_time_idx on audit_log (actor_user_id, occurred_at desc);

-- ---------------------------------------------------------------------------
-- updated_at-Trigger für alle Tabellen mit dieser Spalte
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  for t in
    select c.table_name from information_schema.columns c
    where c.table_schema = 'public' and c.column_name = 'updated_at'
  loop
    execute format('create trigger %I before update on %I for each row execute function app.touch_updated_at()',
                   t || '_touch_updated_at', t);
  end loop;
end $$;
