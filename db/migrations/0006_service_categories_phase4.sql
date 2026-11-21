-- 0006_service_categories_phase4.sql
-- Feinere Servicekategorien für das Startregelwerk der Bedarfserkennung (Phase 4).
-- Die Hauptkategorien aus 0003 bleiben unverändert; neu sind nur Unterkategorien.

insert into service_categories (key, parent_id, name_de, name_en, sort_order)
select v.key, p.id, v.name_de, v.name_en, v.sort_order
from (values
  ('rights_chain',           'media_law',           'Stoff- und Optionsrechte',            'Chain of title & option rights', 11),
  ('coproduction_agreement', 'media_law',           'Koproduktionsverträge',               'Co-production agreements',       12),
  ('music_licensing',        'media_law',           'Musikrechte und Lizenzen',            'Music licensing',                13),
  ('eo_insurance',           'insurance',           'E&O-Versicherung',                    'E&O insurance',                  22),
  ('completion_bond',        'financing',           'Fertigstellungsgarantie',             'Completion bond',                51),
  ('gap_financing',          'financing',           'Zwischen- und Lückenfinanzierung',    'Gap & bridge financing',         52),
  ('international_funding',  'funding',             'Internationale Förderung',            'International funding',          41),
  ('casting',                'production_services', 'Casting',                             'Casting',                        92),
  ('production_payroll',     'production_services', 'Produktionsbuchhaltung und Lohn',     'Production accounting & payroll', 93),
  ('service_production',     'production_services', 'Serviceproduktion im Drehland',       'Service production abroad',      94),
  ('editing',                'post_production',     'Schnitt',                             'Editing',                        101),
  ('sound_mix',              'post_production',     'Sounddesign und Mischung',            'Sound design & mix',             102),
  ('color_grading',          'post_production',     'Color Grading',                       'Color grading',                  103),
  ('vfx',                    'post_production',     'VFX',                                 'VFX',                            104),
  ('dcp_mastering',          'post_production',     'DCP und Mastering',                   'DCP & mastering',                105),
  ('subtitles_dubbing',      'post_production',     'Untertitel und Synchronisation',      'Subtitles & dubbing',            106),
  ('world_sales',            'distribution',        'Weltvertrieb',                        'World sales',                    111),
  ('festival_strategy',      'distribution',        'Festivalstrategie',                   'Festival strategy',              112),
  ('theatrical_distribution','distribution',        'Verleih und Auswertung',              'Distribution',                   113),
  ('marketing_pr',           'distribution',        'Marketing und PR',                    'Marketing & PR',                 114)
) as v(key, parent_key, name_de, name_en, sort_order)
join service_categories p on p.key = v.parent_key
on conflict (key) do nothing;

-- Eine Regel darf pro Projekt höchstens einmal als Anforderung übernommen bzw. verworfen werden.
create unique index requirements_project_rule_uq on requirements (project_id, rule_id) where rule_id is not null;
