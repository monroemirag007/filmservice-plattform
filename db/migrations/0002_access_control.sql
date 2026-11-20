-- 0002_access_control.sql
-- Rollen, Kontextfunktionen, Row Level Security.
-- Portabel: Policies lesen den Request-Kontext aus current_setting('app.user_id'),
-- nicht aus Supabase-spezifischen Funktionen wie auth.uid().
--
-- Ablauf zur Laufzeit (siehe src/infra/db/context.ts):
--   begin;
--   set local role app_rw;
--   select set_config('app.user_id', '<uuid>', true);
--   ... Abfragen ...
--   commit;

-- ---------------------------------------------------------------------------
-- Rolle der Anwendung (ohne BYPASSRLS, besitzt keine Tabellen)
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'app_rw') then
    create role app_rw nologin;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Kontext
-- ---------------------------------------------------------------------------
create or replace function app.current_user_id() returns uuid
language sql stable as $$
  select nullif(current_setting('app.user_id', true), '')::uuid
$$;

create or replace function app.is_platform_admin() returns boolean
language sql stable security definer set search_path = public, app as $$
  select coalesce((select u.is_platform_admin from users u
                   where u.id = app.current_user_id() and u.deleted_at is null), false)
$$;

-- ---------------------------------------------------------------------------
-- Unternehmen
-- ---------------------------------------------------------------------------
create or replace function app.company_role(p_company_id uuid) returns text
language sql stable security definer set search_path = public, app as $$
  select m.role from company_memberships m
  where m.company_id = p_company_id
    and m.user_id = app.current_user_id()
    and m.accepted_at is not null
$$;

create or replace function app.is_company_member(p_company_id uuid) returns boolean
language sql stable as $$ select app.company_role(p_company_id) is not null $$;

create or replace function app.is_company_admin(p_company_id uuid) returns boolean
language sql stable as $$ select coalesce(app.company_role(p_company_id) in ('owner', 'admin'), false) $$;

-- ---------------------------------------------------------------------------
-- Projekte
-- ---------------------------------------------------------------------------
create or replace function app.project_role(p_project_id uuid) returns text
language sql stable security definer set search_path = public, app as $$
  select pm.project_role from project_members pm
  where pm.project_id = p_project_id and pm.user_id = app.current_user_id()
$$;

create or replace function app.project_company_admin(p_project_id uuid) returns boolean
language sql stable security definer set search_path = public, app as $$
  select coalesce((select app.is_company_admin(p.company_id) from projects p where p.id = p_project_id), false)
$$;

create or replace function app.can_read_project(p_project_id uuid) returns boolean
language sql stable as $$
  select app.project_role(p_project_id) is not null or app.project_company_admin(p_project_id)
$$;

create or replace function app.can_edit_project(p_project_id uuid) returns boolean
language sql stable as $$
  select coalesce(app.project_role(p_project_id) in ('lead', 'editor'), false) or app.project_company_admin(p_project_id)
$$;

create or replace function app.can_manage_project(p_project_id uuid) returns boolean
language sql stable as $$
  select coalesce(app.project_role(p_project_id) = 'lead', false) or app.project_company_admin(p_project_id)
$$;

-- Finanzdaten: ausschließlich über das ausdrückliche Recht, auch nicht für Firmen-Admins automatisch.
create or replace function app.can_view_financials(p_project_id uuid) returns boolean
language sql stable security definer set search_path = public, app as $$
  select exists (select 1 from project_members pm
                 where pm.project_id = p_project_id
                   and pm.user_id = app.current_user_id()
                   and pm.can_view_financials)
$$;

-- ---------------------------------------------------------------------------
-- Anbieter
-- ---------------------------------------------------------------------------
create or replace function app.can_manage_provider(p_provider_id uuid) returns boolean
language sql stable security definer set search_path = public, app as $$
  select app.is_platform_admin()
      or coalesce((select app.is_company_admin(p.company_id) from providers p
                   where p.id = p_provider_id and p.company_id is not null), false)
$$;

create or replace function app.is_provider_member(p_provider_id uuid) returns boolean
language sql stable security definer set search_path = public, app as $$
  select coalesce((select app.is_company_member(p.company_id) from providers p
                   where p.id = p_provider_id and p.company_id is not null), false)
$$;

-- Anbieter-Seite einer Anfrage: Mitglied der Anbieterfirma und Anfrage ist kein Entwurf.
create or replace function app.is_inquiry_provider_side(p_inquiry_id uuid) returns boolean
language sql stable security definer set search_path = public, app as $$
  select coalesce((select app.is_provider_member(i.provider_id) and i.status <> 'draft'
                   from inquiries i where i.id = p_inquiry_id), false)
$$;

-- ===========================================================================
-- Fachliche Funktionen (security definer, weil sie Henne-Ei-Probleme der RLS lösen)
-- ===========================================================================

-- Firma anlegen: Firma + Owner-Mitgliedschaft + Free-Plan in einem Schritt.
create or replace function app.create_company(p_kind text, p_name text, p_country text)
returns uuid language plpgsql security definer set search_path = public, app as $$
declare
  v_user uuid := app.current_user_id();
  v_company uuid;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  insert into companies (kind, name, country) values (p_kind, p_name, upper(p_country))
  returning id into v_company;
  insert into company_memberships (company_id, user_id, role, accepted_at)
  values (v_company, v_user, 'owner', now());
  insert into company_subscriptions (company_id, plan_id)
  select v_company, id from plans where key = 'free';
  perform app.write_audit('company.created', v_company, 'company', v_company, '{}'::jsonb);
  return v_company;
end $$;

-- Einladung annehmen: Token-Hash muss gültig sein und zur E-Mail des angemeldeten Benutzers passen.
create or replace function app.accept_invitation(p_token_hash text)
returns uuid language plpgsql security definer set search_path = public, app as $$
declare
  v_user uuid := app.current_user_id();
  v_inv company_invitations%rowtype;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  select * into v_inv from company_invitations
  where token_hash = p_token_hash
    and accepted_at is null and revoked_at is null and expires_at > now()
  for update;
  if not found then
    raise exception 'invitation invalid or expired' using errcode = 'P0002';
  end if;
  if not exists (select 1 from users u where u.id = v_user and lower(u.email) = lower(v_inv.email)) then
    raise exception 'invitation belongs to another e-mail address' using errcode = '42501';
  end if;
  insert into company_memberships (company_id, user_id, role, invited_by, accepted_at)
  values (v_inv.company_id, v_user, v_inv.role, v_inv.invited_by, now())
  on conflict (company_id, user_id) do nothing;
  update company_invitations set accepted_at = now() where id = v_inv.id;
  perform app.write_audit('company.invitation_accepted', v_inv.company_id, 'company_invitation', v_inv.id, '{}'::jsonb);
  return v_inv.company_id;
end $$;

-- Audit-Einträge nur über diese Funktion (direkte Schreibrechte auf audit_log werden entzogen).
-- Der Akteur ist immer der Benutzer aus dem Kontext, außer der Aufruf erfolgt ohne Kontext
-- (z. B. Login-Ereignis), dann darf der Aufrufer ihn angeben.
create or replace function app.write_audit(p_action text, p_company_id uuid, p_entity_type text,
                                           p_entity_id uuid, p_metadata jsonb,
                                           p_actor uuid default null, p_ip_hash text default null,
                                           p_user_agent_hash text default null)
returns void language sql security definer set search_path = public, app as $$
  insert into audit_log (actor_user_id, company_id, action, entity_type, entity_id, metadata, ip_hash, user_agent_hash)
  values (coalesce(app.current_user_id(), p_actor), p_company_id, p_action, p_entity_type, p_entity_id,
          coalesce(p_metadata, '{}'::jsonb), p_ip_hash, p_user_agent_hash)
$$;

-- Ersteller eines Projekts wird automatisch Lead mit Finanzrecht.
create or replace function app.project_after_insert() returns trigger
language plpgsql security definer set search_path = public, app as $$
begin
  if app.current_user_id() is not null then
    insert into project_members (project_id, user_id, project_role, can_view_financials)
    values (new.id, app.current_user_id(), 'lead', true)
    on conflict do nothing;
  end if;
  if new.current_phase_id is not null then
    insert into project_phase_history (project_id, phase_id, entered_by)
    values (new.id, new.current_phase_id, app.current_user_id());
  end if;
  return new;
end $$;
create trigger projects_after_insert after insert on projects
  for each row execute function app.project_after_insert();

-- Ein Projekt kann nicht in eine andere Firma verschoben werden.
create or replace function app.project_guard_company() returns trigger
language plpgsql as $$
begin
  if new.company_id <> old.company_id then
    raise exception 'company_id of a project is immutable' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger projects_guard_company before update on projects
  for each row execute function app.project_guard_company();

-- ===========================================================================
-- Row Level Security
-- Tabellen der Authentifizierung (users, sessions, accounts, verifications,
-- two_factors, rate_limits) haben bewusst KEINE RLS: Sie werden ausschließlich
-- serverseitig von der Auth-Bibliothek genutzt und nie an den Browser exponiert.
-- ===========================================================================
do $$
declare t text;
begin
  foreach t in array array[
    'companies', 'company_memberships', 'company_invitations', 'plans', 'company_subscriptions',
    'production_phases', 'projects', 'project_countries', 'project_locations', 'project_members',
    'project_financials', 'project_phase_history', 'service_categories', 'need_rules', 'requirements',
    'data_sources', 'providers', 'provider_services', 'provider_regions', 'provider_qualifications',
    'matches', 'inquiries', 'inquiry_messages', 'files', 'data_exports', 'deletion_requests', 'audit_log'
  ] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- Referenzdaten: lesbar für alle angemeldeten Kontexte, schreibbar nur für Plattform-Admins
do $$
declare t text;
begin
  foreach t in array array['plans', 'production_phases', 'service_categories', 'need_rules', 'data_sources'] loop
    execute format('create policy %I on %I for select using (app.current_user_id() is not null)', t || '_read', t);
    execute format('create policy %I on %I for all using (app.is_platform_admin()) with check (app.is_platform_admin())', t || '_admin_write', t);
  end loop;
end $$;

-- companies
create policy companies_read on companies for select
  using (app.is_company_member(id) or app.is_platform_admin());
create policy companies_update on companies for update
  using (app.is_company_admin(id)) with check (app.is_company_admin(id));
create policy companies_delete on companies for delete
  using (app.company_role(id) = 'owner');
-- INSERT nur über app.create_company()

-- company_memberships
create policy memberships_read on company_memberships for select
  using (user_id = app.current_user_id() or app.is_company_member(company_id));
create policy memberships_update on company_memberships for update
  using (app.is_company_admin(company_id) and role <> 'owner')
  with check (app.is_company_admin(company_id) and role <> 'owner');
create policy memberships_delete on company_memberships for delete
  using (role <> 'owner' and (app.is_company_admin(company_id) or user_id = app.current_user_id()));
-- INSERT nur über app.create_company() / app.accept_invitation()

-- company_invitations
create policy invitations_admin on company_invitations for all
  using (app.is_company_admin(company_id)) with check (app.is_company_admin(company_id));

-- company_subscriptions
create policy subscriptions_read on company_subscriptions for select
  using (app.is_company_member(company_id));
create policy subscriptions_admin on company_subscriptions for all
  using (app.is_platform_admin()) with check (app.is_platform_admin());

-- projects
create policy projects_read on projects for select using (app.can_read_project(id));
create policy projects_insert on projects for insert with check (app.is_company_admin(company_id));
create policy projects_update on projects for update
  using (app.can_edit_project(id)) with check (app.can_edit_project(id));
create policy projects_delete on projects for delete using (app.company_role(company_id) = 'owner');

-- Projekt-Unterobjekte: lesen = Projekt lesen, schreiben = Projekt bearbeiten
do $$
declare t text;
begin
  foreach t in array array['project_countries', 'project_locations', 'project_phase_history', 'requirements', 'matches'] loop
    execute format('create policy %I on %I for select using (app.can_read_project(project_id))', t || '_read', t);
    execute format('create policy %I on %I for all using (app.can_edit_project(project_id)) with check (app.can_edit_project(project_id))', t || '_write', t);
  end loop;
end $$;

-- project_members: lesen = Projekt lesen, verwalten = Lead / Firmen-Admin
create policy project_members_read on project_members for select using (app.can_read_project(project_id));
create policy project_members_write on project_members for all
  using (app.can_manage_project(project_id)) with check (app.can_manage_project(project_id));

-- project_financials: nur mit ausdrücklichem Finanzrecht
create policy project_financials_access on project_financials for all
  using (app.can_view_financials(project_id)) with check (app.can_view_financials(project_id));

-- providers & Unterobjekte
create policy providers_read on providers for select
  using ((active and app.current_user_id() is not null) or app.can_manage_provider(id) or app.is_provider_member(id));
create policy providers_insert on providers for insert
  with check (app.is_platform_admin() or (company_id is not null and app.is_company_admin(company_id) and managed_by = 'self'));
create policy providers_update on providers for update
  using (app.can_manage_provider(id)) with check (app.can_manage_provider(id));
create policy providers_delete on providers for delete using (app.is_platform_admin());

do $$
declare t text;
begin
  foreach t in array array['provider_services', 'provider_regions', 'provider_qualifications'] loop
    execute format('create policy %I on %I for select using (exists (select 1 from providers p where p.id = provider_id))', t || '_read', t);
    execute format('create policy %I on %I for all using (app.can_manage_provider(provider_id)) with check (app.can_manage_provider(provider_id))', t || '_write', t);
  end loop;
end $$;

-- inquiries: Projektseite verwaltet, Anbieterseite sieht nur gesendete Anfragen
create policy inquiries_read on inquiries for select
  using (app.can_read_project(project_id) or (status <> 'draft' and app.is_provider_member(provider_id)));
create policy inquiries_insert on inquiries for insert
  with check (app.can_manage_project(project_id));
create policy inquiries_update on inquiries for update
  using (app.can_manage_project(project_id) or (status <> 'draft' and app.is_provider_member(provider_id)))
  with check (app.can_manage_project(project_id) or (status <> 'draft' and app.is_provider_member(provider_id)));
create policy inquiries_delete on inquiries for delete
  using (app.can_manage_project(project_id) and status = 'draft');

-- inquiry_messages
create policy inquiry_messages_read on inquiry_messages for select
  using (exists (select 1 from inquiries i where i.id = inquiry_id));
create policy inquiry_messages_insert on inquiry_messages for insert
  with check (author_user_id = app.current_user_id() and exists (select 1 from inquiries i where i.id = inquiry_id));

-- files: Projektseite; Anbieterseite nur an Anfragen hängende, nicht abgelaufene Dateien
create policy files_read on files for select
  using (app.can_read_project(project_id)
         or (inquiry_id is not null and deleted_at is null
             and (expires_at is null or expires_at > now())
             and app.is_inquiry_provider_side(inquiry_id)));
create policy files_write on files for all
  using (app.can_edit_project(project_id)) with check (app.can_edit_project(project_id));

-- data_exports: Lead / Firmen-Admin
create policy data_exports_access on data_exports for all
  using (app.can_manage_project(project_id)) with check (app.can_manage_project(project_id));

-- deletion_requests
create policy deletion_requests_read on deletion_requests for select
  using (requested_by = app.current_user_id()
         or (company_id is not null and app.is_company_admin(company_id)));
create policy deletion_requests_write on deletion_requests for all
  using ((scope = 'project' and app.can_manage_project(subject_id))
         or (scope = 'company' and app.company_role(subject_id) = 'owner')
         or (scope = 'user' and subject_id = app.current_user_id()))
  with check ((scope = 'project' and app.can_manage_project(subject_id))
              or (scope = 'company' and app.company_role(subject_id) = 'owner')
              or (scope = 'user' and subject_id = app.current_user_id()));

-- audit_log: lesen für Firmen-Admins bzw. eigene Einträge; schreiben nur über app.write_audit()
create policy audit_log_read on audit_log for select
  using (actor_user_id = app.current_user_id()
         or (company_id is not null and app.is_company_admin(company_id)));

-- ===========================================================================
-- Rechte
-- ===========================================================================
grant usage on schema public, app to app_rw;
grant select, insert, update, delete on all tables in schema public to app_rw;
grant usage, select on all sequences in schema public to app_rw;
revoke insert, update, delete on audit_log from app_rw;
revoke insert on companies from app_rw;
grant execute on all functions in schema app to app_rw;

-- Supabase legt die Rollen anon/authenticated an und exponiert public über PostgREST.
-- Wir nutzen die Data-API nicht: alle Rechte entziehen (no-op auf anderem Postgres).
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on all tables in schema public from %I', r);
      execute format('revoke all on all sequences in schema public from %I', r);
      execute format('revoke all on all functions in schema app from %I', r);
    end if;
  end loop;
end $$;
