-- 0008_providers_phase5.sql
-- Phase 5: Anbieterprofile, Verifizierung, Selbstpflege mit Freigabe (Entscheidung E7).

-- ---------------------------------------------------------------------------
-- Verifizierung nachvollziehbar machen: wer, wann, auf welcher Grundlage.
-- Kriterien laut Vorgabe der Inhaberin (21.11.2026), alle fünf sind Pflicht:
--   identity            Unternehmensidentität
--   qualification       Fachliche Qualifikation
--   industry_relevance  Branchenrelevanz
--   legal_compliance    Rechtliche und wirtschaftliche Seriosität
--   collaboration       Professionelle Zusammenarbeit
-- verification_evidence hält je Kriterium eine kurze Notiz zum geprüften Nachweis
-- (z. B. "HRB 12345, AG München"), nie die Dokumente selbst.
-- ---------------------------------------------------------------------------
alter table providers
  add column verified_by uuid references users(id) on delete set null,
  add column verification_basis text[] not null default '{}',
  add column verification_evidence jsonb not null default '{}'::jsonb,
  add column verification_note text,
  add column last_reviewed_at timestamptz,
  add constraint providers_verification_basis_check check (verification_basis <@ array[
    'identity', 'qualification', 'industry_relevance', 'legal_compliance', 'collaboration'
  ]::text[]),
  add constraint providers_verification_evidence_check check (jsonb_typeof(verification_evidence) = 'object'),
  add constraint providers_verified_needs_all_criteria_check check (
    verification_status <> 'verified' or verification_basis @> array[
      'identity', 'qualification', 'industry_relevance', 'legal_compliance', 'collaboration'
    ]::text[]
  );
create index providers_verified_by_idx on providers (verified_by);
create index providers_active_idx on providers (active) where active;
create index provider_regions_country_idx on provider_regions (country_code);
create unique index providers_company_uq on providers (company_id) where company_id is not null;

-- ---------------------------------------------------------------------------
-- Schutzregeln für Selbstpflege: Anbieter pflegen Inhalte, aber nur die Plattform
-- entscheidet über Sichtbarkeit, Verifizierung, Partnerstatus und Herkunft.
-- ---------------------------------------------------------------------------
create or replace function app.guard_provider_changes() returns trigger
language plpgsql security definer set search_path = public, app as $$
begin
  if app.current_user_id() is null or app.is_platform_admin() then
    if new.verification_status = 'verified' and (tg_op = 'INSERT' or old.verification_status <> 'verified') then
      new.verified_at := now();
      new.verified_by := app.current_user_id();
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    -- Selbstregistrierung: erst nach Freigabe sichtbar
    new.verification_status := 'pending';
    new.active := false;
    new.is_partner := false;
    new.managed_by := 'self';
    new.verified_at := null;
    new.verified_by := null;
    new.verification_basis := '{}';
    new.verification_evidence := '{}'::jsonb;
    new.verification_note := null;
    new.data_source_id := (select id from data_sources where kind = 'self_service' order by created_at limit 1);
  else
    if new.verification_status is distinct from old.verification_status
       or new.active is distinct from old.active
       or new.is_partner is distinct from old.is_partner
       or new.verified_at is distinct from old.verified_at
       or new.verified_by is distinct from old.verified_by
       or new.verification_basis is distinct from old.verification_basis
       or new.verification_evidence is distinct from old.verification_evidence
       or new.verification_note is distinct from old.verification_note
       or new.data_source_id is distinct from old.data_source_id
       or new.managed_by is distinct from old.managed_by
       or new.company_id is distinct from old.company_id then
      raise exception 'only platform admins can change verification, visibility or origin' using errcode = '42501';
    end if;
  end if;
  new.source_updated_at := now();
  return new;
end $$;

create trigger providers_guard before insert or update on providers
  for each row execute function app.guard_provider_changes();

-- Änderungen an Leistungen/Regionen/Qualifikationen aktualisieren den Stand des Profils
create or replace function app.touch_provider() returns trigger
language plpgsql security definer set search_path = public, app as $$
begin
  update providers set source_updated_at = now()
  where id = coalesce(new.provider_id, old.provider_id);
  return null;
end $$;

create trigger provider_services_touch after insert or update or delete on provider_services
  for each row execute function app.touch_provider();
create trigger provider_regions_touch after insert or update or delete on provider_regions
  for each row execute function app.touch_provider();
create trigger provider_qualifications_touch after insert or update or delete on provider_qualifications
  for each row execute function app.touch_provider();

grant execute on all functions in schema app to app_rw;

-- ---------------------------------------------------------------------------
-- Startbereiche für Partner (Vorgabe der Inhaberin, 21.11.2026):
-- Medienrecht, Filmversicherung, Steuerberatung, Förderberatung, Equipment, Locations,
-- Postproduktion, Produktionsdienstleister, Distribution, Film Commission.
-- Neu ist nur "Film Commission" (öffentliche Stellen für Motive, Genehmigungen, Förderhinweise).
-- ---------------------------------------------------------------------------
insert into service_categories (key, name_de, name_en, sort_order)
values ('film_commission', 'Film Commission', 'Film commission', 65)
on conflict (key) do nothing;
