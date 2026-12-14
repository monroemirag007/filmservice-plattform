# Cinematic Sense – Offene Punkte

Stand: **14.12.2026** · Zugehörige Bestandsaufnahme: [STATUS-IST-ZUSTAND.md](STATUS-IST-ZUSTAND.md)
Priorität: **A** = vor allem anderen · **B** = vor dem Livegang · **C** = später/optional
Wer: **Du** = deine Entscheidung oder Handlung · **Entw.** = Entwicklung

## 1. Sicherung und Versionsverwaltung

| # | Punkt | Prio | Wer |
|---|---|---|---|
| S1 | Phase 7 ist nicht committet (15 geänderte, 11 neue Dateien). Ein Fehler am Rechner würde sie verlieren. | A | Du: Freigabe zum Commit |
| S2 | Kein Remote-Repository: der gesamte Code existiert nur auf diesem Rechner, ohne Sicherung. | A | Du: GitHub-Konto/Repository (privat) anlegen |
| S3 | Git-Identität ist ein Platzhalter (`Filmservice Dev <dev@localhost>`). | B | Du: Name und E-Mail festlegen |
| S4 | CI (Typprüfung, Tests, PostgreSQL 16, Secret-Scan) ist eingerichtet, aber nie gelaufen. Läuft automatisch, sobald S2 erledigt ist. | B | Entw. nach S2 |
| S5 | Eine ältere Nebensitzung wartete auf die Git-Identität; inzwischen überholt und kann geschlossen werden. | C | Du |

## 2. Sicherheit

| # | Punkt | Prio | Wer |
|---|---|---|---|
| R-1 | `nodemailer` (Version ≤ 10.1.3) hat mehrere bekannte Lücken (Kopfzeilen-Einschleusung, Umgehung der Empfängerprüfung, Denial of Service). Wird für jeden Mailversand genutzt. Behebung: Update auf 10.6.x (größerer Versionssprung, Mail-Tests danach nötig). | A | Entw. |
| R-2 | `vitest` und Abhängigkeiten (2 kritisch, 1 mittel): betrifft nur die Testumgebung, nicht die laufende App. Update auf vitest 5 (größerer Versionssprung). | B | Entw. |
| R-3 | Umfassendes Sicherheitsreview (Rechte, RLS, OWASP-Checkliste) ist für Phase 8 geplant, noch nicht erfolgt. | B | Entw. |
| R-4 | Schlüssel (`BETTER_AUTH_SECRET`, `APP_ENCRYPTION_KEY`) liegen nur in `.env.local`. Ohne Sicherung des Verschlüsselungsschlüssels sind verschlüsselte Finanzdaten nicht wiederherstellbar. | B | Du: Schlüssel sicher verwahren (Passwortmanager) |

## 3. Unvollständige Funktionen

| # | Punkt | Stand | Prio | Wer |
|---|---|---|---|---|
| F1 | **Englische Oberfläche** | Grundlage fertig; nur Navigation und Dashboard übersetzt; Umschalter aus | C | Entw. |
| F2 | **Planwechsel Free → Premium** | Limit wird durchgesetzt und angezeigt; Upgrade ist nicht möglich (Zahlungsabwicklung bewusst nicht im MVP) | B | Du: Vorgehen ohne Zahlung (z. B. Freischaltung durch Admin) |
| F3 | **Dateifreigaben an Anfragen (E10)** | Tabelle `files` vorhanden, nicht genutzt; Speicherdienst nicht gewählt | B | Du: Speicher wählen (Empfehlung Hetzner Object Storage) |
| F4 | **Datenexport** (JSON/CSV mit Manifest) | Tabelle `data_exports` vorhanden, keine Funktion | B | Entw. (Phase 8) |
| F5 | **Löschantrag mit Karenzzeit und Löschnachweis** | Tabelle `deletion_requests` vorhanden, keine Funktion | B | Entw. (Phase 8), Du: Fristen (R1) |
| F6 | **Seite „Daten & Datenschutz“** | in der Navigation als „bald“ markiert | B | Entw. (Phase 8) |
| F7 | **Backups mit automatischem Wiederherstellungstest** | nicht vorhanden | B | Entw. (Phase 8) |
| F8 | **Projektabschluss-Ablauf** | Status „abgeschlossen“ setzbar; geführter Abschluss mit Export fehlt | C | Entw. (Phase 8) |
| F9 | Anforderung wird bei „beauftragt“ nicht automatisch erledigt | bewusst manuell (Entscheidung Phase 6) | C | – |
| F10 | Designsystem „finalisieren“ (Phase 7) | Tokens und Komponenten stabil; gemeinsame Durchsicht der Oberfläche steht aus | A | Du: UI-Durchsicht |

## 4. Noch nicht getestet

| # | Punkt | Prio |
|---|---|---|
| T1 | Antwort eines **Anbieters mit eigenem Konto** im Browser (Posteingang, Annehmen/Ablehnen, Nachrichten) – nur durch Integrationstests abgedeckt | A |
| T2 | Englische Oberfläche im Browser (Umschalter aktiviert) | C |
| T3 | Durchklick-Tests im Browser für Hauptabläufe (Registrierung, Projekt anlegen, Anfrage senden) – bisher prüfen die Browser-Tests nur die Barrierefreiheit | B |
| T4 | Admin-Seiten, Finanzbereich und 2FA-Anmeldung in den automatischen Browser-Tests (Testkonto ohne 2FA hat keine Admin-Rechte) | B |
| T5 | Last/Leistung mit vielen Projekten und Anbietern (Dashboard berechnet Vorschläge je Projekt einzeln) | C |
| T6 | Lauf gegen Supabase (bisher nur Docker-PostgreSQL 16 und eingebettete Testdatenbank) | B |
| T7 | Echter E-Mail-Versand über SMTP (bisher nur lokales Testpostfach Mailpit) | B |

## 5. Dokumentation

| # | Punkt | Prio |
|---|---|---|
| D1 | `README.md` beschreibt noch „Stand: Phase 2“ | B |
| D2 | `docs/02-datenmodell.md` ohne Änderungen der Migrationen 0004–0009 | C |
| D3 | Betriebs- und Migrations-Runbook, Datenbankdoku (Phase 9) | B |

## 6. Entscheidungen und Rechtliches (blockierend vor Livegang)

| # | Thema | Wer |
|---|---|---|
| R1 | Fristen: Karenzzeit Löschung, Auto-Löschung abgeschlossener Projekte, Aufbewahrung von Backups und Audit | Du |
| R2 | DSGVO-Rollen (Auftragsverarbeiter / Verantwortlicher), AVV-Vorlage | Du + Rechtsberatung |
| R3 | Provisionsmodell: Nachweis eines Vermittlungserfolgs (Kennzeichen „beauftragt“ ist vorbereitet) | Du |
| R4 | Rechtsgrundlage und Lizenzen für externe Anbieterdaten | Du + Rechtsberatung |
| R5 | Marken- und Domainprüfung „Cinematic Sense“ | Du |
| E2 | Hosting (Hetzner + Coolify) ist entschieden; Konto und Server fehlen | Du |
| P1 | Echte Partner/Anbieter erfassen (bisher nur 3 Testanbieter) | Du |

## 7. Lokale Testdaten (zur Kenntnis)

- Testkonten in `.data/test-accounts.txt` (nicht im Repository).
- Kai Kollege wurde am 21.11. für die Browser-Tests als Bearbeiter zum Testprojekt „Sommernacht in Sevilla“ hinzugefügt.
- Alle Daten in der lokalen Datenbank sind Testdaten und dürfen nicht in die Produktion übernommen werden.
