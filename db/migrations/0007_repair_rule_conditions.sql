-- 0007_repair_rule_conditions.sql
-- Reparatur: Regelbedingungen wurden beim Einspielen über postgres-js doppelt kodiert
-- (als JSON-Text-Skalar statt als Objekt gespeichert). Ursache in src/domain/needs/sync.ts behoben
-- ($n::text::jsonb). Hier werden betroffene Zeilen in echte Objekte zurückverwandelt.
update need_rules
set conditions = (conditions #>> '{}')::jsonb
where jsonb_typeof(conditions) = 'string';

-- Ab jetzt nur noch Objekte zulassen, damit der Fehler nie wieder unbemerkt bleibt.
alter table need_rules add constraint need_rules_conditions_object_check check (jsonb_typeof(conditions) = 'object');
