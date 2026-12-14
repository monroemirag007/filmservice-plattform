# Cinematic Sense – Ist-Zustand

Stand: **14.12.2026** · Bestandsaufnahme ohne Änderung an Anwendungscode, Datenbank oder Git-Historie.
Offene Punkte: [OFFENE-PUNKTE.md](OFFENE-PUNKTE.md)

## 1. Kurzfassung

| Bereich | Stand |
|---|---|
| Entwicklungsphasen | 1–6 committet und abgenommen · **Phase 7 gebaut, aber nicht committet** · Phase 8–9 nicht begonnen |
| Tests | 148/148 grün (PGlite **und** PostgreSQL 16) · Typprüfung fehlerfrei · Produktions-Build erfolgreich · Browser-Tests 11/11 grün |
| Datenbank | 9 Migrationen, alle angewendet, Prüfsummen stimmen mit den Dateien überein |
| Lokal lauffähig | Ja: `docker compose up -d` → `npm run dev` → http://localhost:3000 |
| Größte Risiken | Phase 7 nur lokal (kein Commit, kein Remote-Backup) · Sicherheitslücken in `nodemailer` · Datenschutzfunktionen (Export, Löschung) fehlen |

## 2. Git

- Branch `main`, **8 Commits**, letzter Commit `a79890a Phase 6: Matching und Vermittlung`.
- **Kein Remote** (kein GitHub-Repository). Die Arbeit liegt nur auf diesem Rechner. Die CI-Pipeline in `.github/workflows/ci.yml` ist deshalb noch nie gelaufen.
- Git-Identität ist ein Platzhalter: `Filmservice Dev <dev@localhost>`.
- Keine Stashes, keine weiteren Branches.

### Nicht committete Änderungen (alle aus Phase 7)

**Geändert (15 Dateien, +503 / −117 Zeilen):**

| Datei | Änderung |
|---|---|
| `app/(app)/dashboard/page.tsx` | Dashboard neu: Plananzeige, Einstieg in 4 Schritten, Kennzahlen, Fristen, nächste Schritte, laufende Vermittlungen, eigene Ansicht für Anbieter |
| `app/(app)/layout.tsx` | Navigation übersetzbar, aktuelle Seite markiert, „Zum Inhalt springen“, Handymenü als Überlagerung, Sprachumschalter (abgeschaltet) |
| `app/(app)/actions.ts` | Neue Aktion `setLocaleAction` (Sprach-Cookie) |
| `app/(app)/projects/page.tsx`, `projects/new/page.tsx` | Hinweis und Sperre des Knopfs bei erreichtem Projektlimit |
| `app/layout.tsx` | `<html lang>` folgt der gewählten Sprache |
| `src/domain/needs/service.ts` | Neue Abfrage `attentionItems` (Fristen und eigene Aufgaben) |
| `src/components/brand.tsx`, `sign-out-button.tsx` | Texte übergebbar (für Übersetzung) |
| `package.json`, `package-lock.json` | `@playwright/test`, `@axe-core/playwright`, Skript `test:e2e` |
| `.gitignore`, `.env.example` | Playwright-Ordner, Schalter `FEATURE_ENGLISH_UI` |
| `CLAUDE.md`, `docs/06-offene-entscheidungen.md` | Befehle und Entscheidungen zu Phase 7 |

**Neu (11 Dateien):** `src/domain/plans/service.ts`, `src/i18n/` (config, server, messages/de, messages/en), `src/lib/features.ts`, `src/components/nav-links.tsx`, `tests/dashboard.test.ts`, `playwright.config.ts`, `e2e/a11y.spec.ts`, `e2e/auth.setup.ts`.

**Gelöscht:** keine.

**Nicht im Repository, nur lokal** (absichtlich ignoriert): `.env.local` (Schlüssel), `.data/` (Testkonten), `e2e/.auth/` (gespeicherte Testsitzung), `.claude/skills/`, Build-Ausgaben.

Datenbankstruktur: **unverändert seit dem letzten Commit** (keine neue Migration in Phase 7).

## 3. Dokumente

| Dokument | Vorhanden | Aktuell? |
|---|---|---|
| `docs/README.md` (Übersicht Konzept) | ✅ | Stand 18.11. |
| `docs/01-architektur.md` | ✅ | Stand 18.11., inhaltlich gültig |
| `docs/02-datenmodell.md` | ✅ | Stand 18.11.; spätere Migrationen 0004–0009 dort nicht nachgetragen |
| `docs/03-sicherheit-berechtigungen.md` | ✅ | Stand 18.11. |
| `docs/04-migration-datenhoheit.md` | ✅ | Stand 18.11. |
| `docs/05-entwicklungsplan.md` | ✅ | Phasenplan 1–9, gültig |
| `docs/06-offene-entscheidungen.md` | ✅ | Laufend gepflegt, Stand 21.11. |
| `docs/phase-3-projektfelder.md` | ✅ | freigegeben |
| `README.md` (Projekt) | ✅ | **Veraltet**: beschreibt noch „Stand: Phase 2“ |
| `CLAUDE.md` (Regeln für die KI) | ✅ | aktuell |
| Betriebs-/Migrations-Runbook, Datenschutzseiten | ❌ | geplant für Phase 8–9 |

## 4. Anwendungsmodule

Technik: Next.js 16 (App Router), React 19, TypeScript, Tailwind 4, Better Auth 1.7, Drizzle ORM 0.45, PostgreSQL 16, Zod 4.

### Fachlogik (`src/domain`)

| Modul | Inhalt | Status |
|---|---|---|
| `access` | Rollen und Rechte (Firma, Projekt, 2FA-Pflicht) | fertig |
| `companies` | Firmen, Mitglieder, Einladungen | fertig |
| `projects` | Projekte, Phasen, Länder, Drehorte, Team, Finanzbereich (verschlüsselt), Projektlimit | fertig |
| `needs` | Regelwerk (34 Regeln), Bedarfserkennung, Anforderungen/Aufgaben, Fristenliste | fertig |
| `providers` | Anbieterprofile, Verifizierung (5 Kriterien), Selbstregistrierung, Kuration, CSV-Import | fertig |
| `matching` | Punktzahl mit Begründung, Merkliste, Freigabedialog, Anfragen, Nachrichten, Abschluss | fertig (ohne Dateien) |
| `plans` | Plan und Nutzung (Free/Premium/Business) | Anzeige fertig, **kein Planwechsel möglich** |
| `shared` | Audit-Protokoll, Fehler, Tokens | fertig |

### Infrastruktur (`src/infra`, `src/lib`, `src/i18n`)

- `infra/db`: Verbindung, `withRequestContext` (RLS-Kontext), eigener Migrator mit Prüfsummen, Drizzle-Schema.
- `infra/crypto`: Feldverschlüsselung AES-256-GCM mit Schlüsselrotation.
- `infra/mail`: E-Mail-Versand (Konsole oder SMTP), Versand erst nach erfolgreichem Datenbank-Commit.
- `lib`: Auth-Konfiguration, Sitzung, Funktionsschalter.
- `i18n`: Deutsch/Englisch; Englisch nur für Navigation und Dashboard übersetzt, Umschalter aus.

### Oberfläche (`app`) – 31 Seiten

- **Öffentlich:** Startseite, Registrieren, Anmelden, 2FA-Code, Passwort vergessen/zurücksetzen, Einladung annehmen.
- **Einrichtung:** Onboarding (Firma anlegen), Sicherheit/2FA.
- **Produktion:** Dashboard, Projekte (Liste, neu, Übersicht, bearbeiten, Team, Finanzen, Anforderungen, Anbietersuche, Anfrage senden, Vermittlungen), Services, Anbieter, Vermittlungen, Unternehmen & Team.
- **Anbieter:** Anbieterprofil, Posteingang, Anfrage beantworten.
- **Plattform-Admin:** Anbieter verwalten und prüfen, Regelwerk.
- **Platzhalter:** „Daten & Datenschutz“ (in der Navigation als „bald“ markiert, keine Seite).

## 5. Datenbank und Migrationen

| Nr. | Datei | Inhalt | Angewendet |
|---|---|---|---|
| 0001 | core_schema | Alle Tabellen der Bereiche A–I | 18.11. |
| 0002 | access_control | Rollen, RLS-Policies, Hilfsfunktionen | 18.11. |
| 0003 | reference_data | Phasen, Kategorien, Pläne | 18.11. |
| 0004 | two_factor_lockout | 2FA-Sperre | 18.11. |
| 0005 | projects_phase3 | Genres, Auswertung, Projektlimit, Indizes | 21.11. |
| 0006 | service_categories_phase4 | Unterkategorien, Regel-Index | 21.11. |
| 0007 | repair_rule_conditions | Reparatur doppelt kodierter Regeln | 21.11. |
| 0008 | providers_phase5 | Verifizierung, Schutz-Trigger für Anbieter | 21.11. |
| 0009 | inquiries_phase6 | Schutz der Freigabe-Snapshots | 21.11. |

- **Vollständig und versioniert:** fortlaufend nummeriert, ohne Lücken; Prüfsummen (SHA-256) der Dateien stimmen mit der Tabelle `schema_migrations` überein; `npm run db:migrate` meldet „Datenbank ist aktuell“.
- `tests/schema-drift.test.ts` bestätigt, dass Drizzle-Schema und Datenbank übereinstimmen.
- **Angelegt, aber von der Anwendung noch nicht genutzt:** `files`, `data_exports`, `deletion_requests` (für Phase 6/8 vorgesehen).
- Lokale Daten: 3 Benutzer, 1 Projekt, 3 Testanbieter, 1 Anfrage, 34 Regeln (alles Testdaten).

## 6. Teststatus (ausgeführt am 14.12.2026)

| Prüfung | Befehl | Ergebnis |
|---|---|---|
| Unit- und Integrationstests (eingebettete DB) | `npm test` | ✅ 11 Dateien, **148/148** |
| Dieselben Tests gegen PostgreSQL 16 | `TEST_DATABASE_URL=… npm test` | ✅ **148/148** |
| Typprüfung | `npm run typecheck` | ✅ fehlerfrei |
| Produktions-Build | `npm run build` | ✅ erfolgreich (nur Hinweise `DEP0169` aus einer Bibliothek) |
| Browser-Tests Barrierefreiheit | `npm run test:e2e` | ✅ 11/11, **19 Seiten** auf Desktop und Handy ohne Verstoß gegen WCAG 2.1 AA |
| Lighthouse Barrierefreiheit | manuell, 21.11. | ✅ 100/100 auf 9 Seiten |
| Abhängigkeiten | `npm audit` | ⚠️ 4 Meldungen, siehe Risiken |

**Was die Tests abdecken:**
- **Unit-Tests** (reine Logik, ohne Datenbank): Regelauswertung, Matching-Punktzahl, Verschlüsselung, Rechteregeln, Übersetzungen.
- **Integrationstests** (gegen echte Datenbank mit RLS): Migrationen, Schema-Abgleich, 24 Mandantentrennungs-Szenarien, Anmeldung/2FA, Projekte, Bedarfe, Anbieter, Matching und Vermittlung (Bedarf → Match → Anfrage → Antwort), Dashboard-Abfragen.
- **Browser-Tests:** nur Barrierefreiheit (Seiten laden und sind zugänglich); **keine** Klick-Abläufe.

**Nicht automatisiert im Browser geprüft:** Registrierung mit E-Mail-Bestätigung, 2FA-Anmeldung, Einladung annehmen, Anfrage senden, Antwort eines Anbieters mit eigenem Konto, Admin-Seiten, Finanzbereich, Onboarding einer neuen Firma. Diese Abläufe sind über Integrationstests abgedeckt bzw. einmalig von Hand im Browser durchgespielt worden (Phasen 2–6), außer der Anbieterantwort.

## 7. Bekannte Fehler

Es sind **keine offenen Funktionsfehler** bekannt. Alle in früheren Phasen gefundenen Fehler sind behoben und mit Tests abgesichert. Bekannte Auffälligkeiten:

- `DeprecationWarning DEP0169 (url.parse)` im Serverprotokoll – stammt aus einer Bibliothek, harmlos.
- Links in E-Mails (Einladungen, Anfragen) fallen auf `http://localhost:3000` zurück, wenn `APP_URL` nicht gesetzt ist. Lokal richtig, im Betrieb muss `APP_URL` gesetzt sein.

Details zu offenen Punkten, Lücken und Risiken: [OFFENE-PUNKTE.md](OFFENE-PUNKTE.md).
