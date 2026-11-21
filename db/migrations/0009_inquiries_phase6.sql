-- 0009_inquiries_phase6.sql
-- Phase 6: Vermittlung. Schutzregeln, damit freigegebene Daten unveränderlich und
-- die Rollen von Produktion und Anbieter sauber getrennt bleiben.

-- Freigegebene Daten (Snapshot) sind nach dem Senden unveränderlich – für beide Seiten.
-- Der Anbieter darf nur antworten (gesehen / angenommen / abgelehnt / im Kontakt);
-- Abschluss, Ergebnis und Rückmeldung gehören der Produktion.
create or replace function app.guard_inquiry_changes() returns trigger
language plpgsql security definer set search_path = public, app as $$
declare
  v_project_side boolean := app.can_manage_project(old.project_id);
  v_provider_side boolean := app.is_provider_member(old.provider_id);
begin
  if app.current_user_id() is null then
    return new; -- Systemjobs
  end if;

  if new.project_id <> old.project_id or new.provider_id <> old.provider_id
     or new.match_id is distinct from old.match_id or new.sender_user_id is distinct from old.sender_user_id then
    raise exception 'inquiry parties are immutable' using errcode = '42501';
  end if;

  if old.status <> 'draft' and (new.shared_snapshot is distinct from old.shared_snapshot
      or new.shared_fields is distinct from old.shared_fields or new.message is distinct from old.message) then
    raise exception 'shared data of a sent inquiry is immutable' using errcode = '42501';
  end if;

  if v_provider_side and not v_project_side then
    if new.status not in ('viewed', 'accepted', 'declined', 'in_contact')
       or old.status in ('draft', 'closed', 'declined')
       or new.outcome is distinct from old.outcome
       or new.commission_eligible is distinct from old.commission_eligible
       or new.customer_feedback is distinct from old.customer_feedback
       or new.closed_at is distinct from old.closed_at
       or new.sent_at is distinct from old.sent_at then
      raise exception 'providers can only respond to an inquiry' using errcode = '42501';
    end if;
  end if;

  if v_project_side and not v_provider_side then
    if new.status in ('viewed', 'accepted', 'declined') and new.status is distinct from old.status then
      raise exception 'only the provider can respond' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger inquiries_guard before update on inquiries
  for each row execute function app.guard_inquiry_changes();

create index inquiries_status_idx on inquiries (status);
create index matches_requirement_idx on matches (requirement_id);

grant execute on all functions in schema app to app_rw;
