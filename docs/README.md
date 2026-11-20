# Filmservice- und Vermittlungsplattform – Konzeptdokumentation (Phase 1)

Stand: 13.11.2026 · Status: **Entwurf zur Freigabe** – es wurde noch kein Anwendungscode geschrieben.

| Nr. | Dokument | Inhalt |
|---|---|---|
| 1 | [01-architektur.md](01-architektur.md) | Technisches Architekturkonzept, Tech-Stack, Module, Bedarfserkennung, Matching |
| 2–4 | [02-datenmodell.md](02-datenmodell.md) | Datenbankdiagramm (ERD), alle Datenobjekte, Beziehungen, Datenklassen |
| 5 | [03-sicherheit-berechtigungen.md](03-sicherheit-berechtigungen.md) | Rollen, Rechte, Mandantentrennung, RLS, Verschlüsselung, Audit |
| 6 | [04-migration-datenhoheit.md](04-migration-datenhoheit.md) | Export, Löschkonzept, Backups, Migration auf eigene Infrastruktur |
| 7 | [05-entwicklungsplan.md](05-entwicklungsplan.md) | Arbeitsschritte je Phase, Abnahmekriterien |
| – | [06-offene-entscheidungen.md](06-offene-entscheidungen.md) | Technische Entscheidungen, die vor Phase 2 getroffen werden müssen |

## Leitidee in einem Satz

Die Plattform ist ein **temporärer, projektbezogener Arbeits- und Vermittlungsraum** –
`FILMPROJEKT → PRODUKTIONSPHASE → BEDARF → SERVICE → ANBIETER → VERMITTLUNG` –
und **kein** dauerhafter Datenspeicher der Filmbranche.
