-- 0003_reference_data.sql
-- Referenzdaten, die jede Umgebung braucht (Phasen, Servicekategorien, Pläne, eigene Datenquellen).
-- Idempotent über "on conflict do nothing", damit erneutes Ausführen nichts zerstört.

insert into production_phases (key, sort_order, name_de, name_en) values
  ('development',     1, 'Entwicklung',      'Development'),
  ('financing',       2, 'Finanzierung',     'Financing'),
  ('pre_production',  3, 'Vorproduktion',    'Pre-Production'),
  ('production',      4, 'Dreh',             'Production'),
  ('post_production', 5, 'Postproduktion',   'Post-Production'),
  ('distribution',    6, 'Auswertung',       'Distribution')
on conflict (key) do nothing;

insert into service_categories (key, name_de, name_en, sort_order) values
  ('media_law',            'Medienrecht',                  'Media law',               10),
  ('insurance',            'Versicherungen',               'Insurance',               20),
  ('tax_advice',           'Steuerberatung',               'Tax advice',              30),
  ('funding',              'Förderungen',                  'Public funding',          40),
  ('financing',            'Finanzierung',                 'Financing',               50),
  ('locations',            'Locations',                    'Locations',               60),
  ('equipment',            'Equipment',                    'Equipment',               70),
  ('permits',              'Genehmigungen',                'Permits',                 80),
  ('production_services',  'Produktionsdienstleistungen',  'Production services',     90),
  ('post_production',      'Postproduktion',               'Post-production',        100),
  ('distribution',         'Distribution',                 'Distribution',           110),
  ('other',                'Weitere Leistungen',           'Other services',         999)
on conflict (key) do nothing;

-- Unterkategorien, die das Regelwerk aus dem Konzept braucht
insert into service_categories (key, parent_id, name_de, name_en, sort_order)
select v.key, p.id, v.name_de, v.name_en, v.sort_order
from (values
  ('tax_advice_international', 'tax_advice',          'Internationale Steuerberatung', 'International tax advice', 31),
  ('film_insurance',           'insurance',           'Filmversicherung',              'Film insurance',           21),
  ('location_management',      'locations',           'Location Management',           'Location management',      61),
  ('production_coordination',  'production_services', 'Produktionskoordination',       'Production coordination',  91)
) as v(key, parent_key, name_de, name_en, sort_order)
join service_categories p on p.key = v.parent_key
on conflict (key) do nothing;

insert into plans (key, name, price_cents, currency, features) values
  ('free',     'Free',     0,    'EUR', '{"max_active_projects": 1, "advanced_management": false}'),
  ('premium',  'Premium',  2990, 'EUR', '{"max_active_projects": 10, "advanced_management": true}'),
  ('business', 'Business', 0,    'EUR', '{"max_active_projects": null, "advanced_management": true, "custom_pricing": true}')
on conflict (key) do nothing;

-- Eigene Datenquellen der Plattform (jeder Anbieter-Datensatz verweist auf seine Herkunft)
insert into data_sources (name, kind, origin_description, usage_rights, interface_type)
select v.* from (values
  ('Selbstpflege durch Anbieter', 'self_service', 'Vom Anbieter selbst angelegtes und gepflegtes Profil', 'Einwilligung des Anbieters bei Registrierung (Nutzungsbedingungen)', 'manual'),
  ('Kuratiert durch Plattform',   'curated',      'Von der Plattform manuell erfasst aus öffentlich zugänglichen Angaben bzw. mit Zustimmung des Anbieters', 'Nur mit Quellenangabe; Anbieter wird informiert und kann Profil übernehmen oder löschen lassen', 'manual')
) as v(name, kind, origin_description, usage_rights, interface_type)
where not exists (select 1 from data_sources d where d.kind = v.kind);
