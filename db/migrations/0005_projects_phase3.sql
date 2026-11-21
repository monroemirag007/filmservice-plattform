-- 0005_projects_phase3.sql
-- Phase 3 (Projektverwaltung) gemäß Freigabe vom 21.11.2026:
--   * mehrere Genres, geplante Auswertung, Budgetspanne "noch offen"
--   * exaktes Budget nur noch verschlüsselt
--   * Projekt-Limit je Plan, Phasenverlauf automatisch
-- Außerdem Regeln aus dem Skill "Postgres Best Practices":
--   * Indizes auf alle Fremdschlüssel (schema-foreign-key-indexes)
--   * app.current_user_id() in Policies einmal pro Abfrage statt pro Zeile (security-rls-performance)
--   * EXECUTE auf app-Funktionen nur für app_rw (security-privileges)

-- ---------------------------------------------------------------------------
-- Projekte: Genres, Auswertung, Budget "noch offen"
-- ---------------------------------------------------------------------------
alter table projects
  add column genres text[] not null default '{}',
  add column distribution_channels text[] not null default '{}';

update projects set genres = array[genre] where genre is not null;
alter table projects drop column genre;

alter table projects add constraint projects_genres_check check (genres <@ array[
  'drama', 'comedy', 'thriller', 'crime', 'horror', 'science_fiction', 'fantasy', 'action', 'romance',
  'family', 'animation', 'biography', 'historical', 'experimental', 'other'
]::text[]);
alter table projects add constraint projects_distribution_channels_check check (distribution_channels <@ array[
  'cinema', 'tv', 'streaming', 'festival', 'online'
]::text[]);

alter table projects drop constraint projects_budget_band_check;
update projects set budget_band = 'open' where budget_band is null;
alter table projects
  alter column budget_band set default 'open',
  alter column budget_band set not null,
  add constraint projects_budget_band_check
    check (budget_band in ('open', 'lt_100k', '100k_500k', '500k_1m', '1m_5m', 'gt_5m'));

-- Pro Projekt genau ein Hauptland
create unique index project_countries_one_primary_uq on project_countries (project_id) where role = 'primary';

-- ---------------------------------------------------------------------------
-- Finanzen: exaktes Budget nur verschlüsselt (Entscheidung E6)
-- ---------------------------------------------------------------------------
alter table project_financials add column budget_total_enc text;
alter table project_financials drop column budget_total_cents;

-- ---------------------------------------------------------------------------
-- Projekt-Limit je Plan (Free = 1 aktives Projekt, Premium = 10, Business = unbegrenzt)
-- ---------------------------------------------------------------------------
create or replace function app.enforce_project_limit() returns trigger
language plpgsql security definer set search_path = public, app as $$
declare
  v_limit integer;
  v_active integer;
begin
  if new.status <> 'active' or (tg_op = 'UPDATE' and old.status = 'active') then
    return new;
  end if;
  -- Nur für Berechtigte zählen: Sonst verriete die Meldung Unberechtigten etwas über fremde Projekte.
  -- Die RLS-Policy lehnt solche Zugriffe anschließend ohnehin ab.
  if app.current_user_id() is not null and not app.can_edit_project(new.id) and not app.is_company_admin(new.company_id) then
    return new;
  end if;

  select (p.features ->> 'max_active_projects')::integer into v_limit
  from company_subscriptions s join plans p on p.id = s.plan_id
  where s.company_id = new.company_id and s.status in ('active', 'trialing');
  if not found then
    select (features ->> 'max_active_projects')::integer into v_limit from plans where key = 'free';
  end if;
  if v_limit is null then
    return new; -- unbegrenzt
  end if;

  -- Sperre je Firma, damit parallele Anlagen das Limit nicht überholen
  perform pg_advisory_xact_lock(hashtextextended(new.company_id::text, 0));
  select count(*) into v_active from projects
  where company_id = new.company_id and status = 'active' and id <> new.id;

  if v_active >= v_limit then
    raise exception 'project limit reached'
      using errcode = 'P0001', detail = format('limit=%s', v_limit),
            hint = 'Plan upgraden oder ein Projekt abschließen bzw. pausieren';
  end if;
  return new;
end $$;

create trigger projects_enforce_limit before insert or update of status on projects
  for each row execute function app.enforce_project_limit();

-- ---------------------------------------------------------------------------
-- Finanzrecht darf nur vergeben, wer es selbst hat
-- (Ausnahme: das allererste Recht beim Anlegen des Projekts)
-- ---------------------------------------------------------------------------
create or replace function app.guard_financial_grant() returns trigger
language plpgsql security definer set search_path = public, app as $$
begin
  if new.can_view_financials
     and (tg_op = 'INSERT' or not old.can_view_financials)
     and app.current_user_id() is not null
     and exists (select 1 from project_members pm
                 where pm.project_id = new.project_id and pm.can_view_financials
                   and pm.user_id <> new.user_id)
     and not app.can_view_financials(new.project_id) then
    raise exception 'only members with financial access can grant it' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger project_members_guard_financial_grant before insert or update of can_view_financials on project_members
  for each row execute function app.guard_financial_grant();

-- ---------------------------------------------------------------------------
-- Phasenwechsel schreibt den Verlauf automatisch
-- ---------------------------------------------------------------------------
create or replace function app.project_phase_changed() returns trigger
language plpgsql security definer set search_path = public, app as $$
begin
  if new.current_phase_id is distinct from old.current_phase_id then
    update project_phase_history set left_at = now()
    where project_id = new.id and left_at is null;
    if new.current_phase_id is not null then
      insert into project_phase_history (project_id, phase_id, entered_by)
      values (new.id, new.current_phase_id, app.current_user_id());
    end if;
  end if;
  return new;
end $$;

create trigger projects_phase_changed after update of current_phase_id on projects
  for each row execute function app.project_phase_changed();

-- ---------------------------------------------------------------------------
-- Indizes auf Fremdschlüssel (Löschkaskaden und Joins ohne Seq-Scan)
-- ---------------------------------------------------------------------------
create index company_invitations_invited_by_idx  on company_invitations (invited_by);
create index company_memberships_invited_by_idx  on company_memberships (invited_by);
create index company_subscriptions_plan_idx      on company_subscriptions (plan_id);
create index data_exports_requested_by_idx       on data_exports (requested_by);
create index files_inquiry_idx                   on files (inquiry_id);
create index files_uploaded_by_idx               on files (uploaded_by);
create index inquiries_sender_idx                on inquiries (sender_user_id);
create index inquiry_messages_author_idx         on inquiry_messages (author_user_id);
create index matches_provider_idx                on matches (provider_id);
create index matches_service_category_idx        on matches (service_category_id);
create index need_rules_phase_idx                on need_rules (phase_id);
create index need_rules_service_category_idx     on need_rules (service_category_id);
create index need_rules_updated_by_idx           on need_rules (updated_by);
create index project_financials_updated_by_idx   on project_financials (updated_by);
create index project_phase_history_entered_by_idx on project_phase_history (entered_by);
create index project_phase_history_phase_idx     on project_phase_history (phase_id);
create index projects_created_by_idx             on projects (created_by);
create index projects_current_phase_idx          on projects (current_phase_id);
create index provider_qualifications_provider_idx on provider_qualifications (provider_id);
create index provider_services_category_idx      on provider_services (service_category_id);
create index providers_data_source_idx           on providers (data_source_id);
create index requirements_assignee_idx           on requirements (assignee_user_id);
create index requirements_phase_idx              on requirements (phase_id);
create index requirements_rule_idx               on requirements (rule_id);
create index requirements_service_category_idx   on requirements (service_category_id);
create index service_categories_parent_idx       on service_categories (parent_id);

-- ---------------------------------------------------------------------------
-- Policies: Benutzer-ID einmal pro Abfrage auswerten ((select ...) → InitPlan)
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['plans', 'production_phases', 'service_categories', 'need_rules', 'data_sources'] loop
    execute format('alter policy %I on %I using ((select app.current_user_id()) is not null)', t || '_read', t);
  end loop;
end $$;

alter policy memberships_read on company_memberships
  using (user_id = (select app.current_user_id()) or app.is_company_member(company_id));
alter policy memberships_delete on company_memberships
  using (role <> 'owner' and (app.is_company_admin(company_id) or user_id = (select app.current_user_id())));
alter policy providers_read on providers
  using ((active and (select app.current_user_id()) is not null) or app.can_manage_provider(id) or app.is_provider_member(id));
alter policy inquiry_messages_insert on inquiry_messages
  with check (author_user_id = (select app.current_user_id()) and exists (select 1 from inquiries i where i.id = inquiry_id));
alter policy deletion_requests_read on deletion_requests
  using (requested_by = (select app.current_user_id())
         or (company_id is not null and app.is_company_admin(company_id)));
alter policy deletion_requests_write on deletion_requests
  using ((scope = 'project' and app.can_manage_project(subject_id))
         or (scope = 'company' and app.company_role(subject_id) = 'owner')
         or (scope = 'user' and subject_id = (select app.current_user_id())))
  with check ((scope = 'project' and app.can_manage_project(subject_id))
              or (scope = 'company' and app.company_role(subject_id) = 'owner')
              or (scope = 'user' and subject_id = (select app.current_user_id())));
alter policy audit_log_read on audit_log
  using (actor_user_id = (select app.current_user_id())
         or (company_id is not null and app.is_company_admin(company_id)));

-- ---------------------------------------------------------------------------
-- EXECUTE auf app-Funktionen nur für die Anwendungsrolle
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema app from public;
grant execute on all functions in schema app to app_rw;
alter default privileges in schema app revoke execute on functions from public;
alter default privileges in schema app grant execute on functions to app_rw;
