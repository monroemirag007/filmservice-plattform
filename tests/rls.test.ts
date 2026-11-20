/**
 * Mandantentrennung und Berechtigungen – direkt auf Datenbankebene (Row Level Security).
 * Alle Abfragen laufen wie in der App als Rolle app_rw mit gesetztem app.user_id.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashToken } from "../src/domain/shared/tokens";
import { asUser, createCompanyAs, createTestDb, createUser, type TestDb } from "./helpers/db";

let t: TestDb;
const u: Record<"alice" | "bob" | "carol" | "dave" | "erin" | "admin", string> = {} as never;
let alpha: string; // Produktionsfirma von Alice
let beta: string; // Produktionsfirma von Bob
let gamma: string; // Dienstleisterfirma von Erin
let project: string; // Projekt von Alpha
let provider: string; // Anbieterprofil von Gamma

const count = async (userId: string | null, sql: string, params: unknown[] = []) =>
  asUser(t.db, userId, async (tx) => (await tx.query(sql, params)).length);

beforeAll(async () => {
  t = await createTestDb();
  for (const name of ["alice", "bob", "carol", "dave", "erin"] as const) u[name] = await createUser(t.db, `${name}@example.com`);
  u.admin = await createUser(t.db, "admin@example.com", { platformAdmin: true });
  alpha = await createCompanyAs(t.db, u.alice, "Alpha Film");
  beta = await createCompanyAs(t.db, u.bob, "Beta Pictures");
  gamma = await createCompanyAs(t.db, u.erin, "Gamma Versicherungen", "provider");

  project = randomUUID();
  await asUser(t.db, u.alice, async (tx) => {
    const [phase] = await tx.query<{ id: string }>("select id from production_phases where key = 'pre_production'");
    await tx.query(
      "insert into projects (id, company_id, title, project_type, current_phase_id, budget_band) values ($1, $2, 'Sommernacht', 'feature', $3, '500k_1m')",
      [project, alpha, phase!.id],
    );
    await tx.query("insert into project_financials (project_id, budget_total_cents) values ($1, 80000000)", [project]);
  });
});
afterAll(() => t.close());

describe("Unternehmen", () => {
  it("Firma anlegen macht den Ersteller zum Inhaber mit Free-Plan", async () => {
    const rows = await asUser(t.db, u.alice, (tx) =>
      tx.query<{ role: string; plan: string }>(
        `select m.role, p.key as plan from company_memberships m
         join company_subscriptions s on s.company_id = m.company_id join plans p on p.id = s.plan_id
         where m.company_id = $1`,
        [alpha],
      ),
    );
    expect(rows).toEqual([{ role: "owner", plan: "free" }]);
  });

  it("fremde Firmen und deren Mitglieder sind unsichtbar", async () => {
    expect(await count(u.bob, "select 1 from companies where id = $1", [alpha])).toBe(0);
    expect(await count(u.bob, "select 1 from company_memberships where company_id = $1", [alpha])).toBe(0);
    expect(await count(u.bob, "select 1 from companies")).toBe(1);
  });

  it("Firmen können nicht direkt eingefügt werden (nur über app.create_company)", async () => {
    await expect(
      asUser(t.db, u.bob, (tx) => tx.query("insert into companies (kind, name, country) values ('production', 'X', 'DE')")),
    ).rejects.toThrow(/permission denied/);
  });

  it("ohne Benutzerkontext ist nichts sichtbar und nichts anlegbar", async () => {
    expect(await count(null, "select 1 from companies")).toBe(0);
    expect(await count(null, "select 1 from projects")).toBe(0);
    await expect(asUser(t.db, null, (tx) => tx.query("select app.create_company('production', 'X', 'DE')"))).rejects.toThrow(
      /not authenticated/,
    );
  });

  it("Mitglieder können sich nicht selbst zum Admin machen", async () => {
    // Carol wird als Mitglied eingeladen …
    const token = "carol-token";
    await asUser(t.db, u.alice, (tx) =>
      tx.query(
        "insert into company_invitations (company_id, email, role, token_hash, invited_by, expires_at) values ($1, 'carol@example.com', 'member', $2, $3, now() + interval '7 days')",
        [alpha, hashToken(token), u.alice],
      ),
    );
    await asUser(t.db, u.carol, (tx) => tx.query("select app.accept_invitation($1)", [hashToken(token)]));
    // … und versucht, ihre Rolle zu ändern
    await asUser(t.db, u.carol, (tx) =>
      tx.query("update company_memberships set role = 'admin' where company_id = $1 and user_id = $2", [alpha, u.carol]),
    );
    const [row] = await t.db.query<{ role: string }>(
      "select role from company_memberships where company_id = $1 and user_id = $2",
      [alpha, u.carol],
    );
    expect(row!.role).toBe("member");
  });
});

describe("Einladungen", () => {
  it("gelten nur für die eingeladene E-Mail-Adresse", async () => {
    const token = "fuer-erin";
    await asUser(t.db, u.alice, (tx) =>
      tx.query(
        "insert into company_invitations (company_id, email, role, token_hash, expires_at) values ($1, 'erin@example.com', 'member', $2, now() + interval '1 day')",
        [alpha, hashToken(token)],
      ),
    );
    await expect(
      asUser(t.db, u.dave, (tx) => tx.query("select app.accept_invitation($1)", [hashToken(token)])),
    ).rejects.toThrow(/another e-mail/);
  });

  it("abgelaufene Einladungen werden abgelehnt", async () => {
    const token = "abgelaufen";
    await asUser(t.db, u.alice, (tx) =>
      tx.query(
        "insert into company_invitations (company_id, email, role, token_hash, expires_at) values ($1, 'dave@example.com', 'member', $2, now() - interval '1 minute')",
        [alpha, hashToken(token)],
      ),
    );
    await expect(
      asUser(t.db, u.dave, (tx) => tx.query("select app.accept_invitation($1)", [hashToken(token)])),
    ).rejects.toThrow(/invalid or expired/);
  });

  it("nur Admins sehen und verwalten Einladungen", async () => {
    expect(await count(u.carol, "select 1 from company_invitations where company_id = $1", [alpha])).toBe(0);
    expect(await count(u.alice, "select 1 from company_invitations where company_id = $1", [alpha])).toBeGreaterThan(0);
  });
});

describe("Projekte", () => {
  it("Ersteller wird automatisch Lead mit Finanzrecht, Phasenverlauf beginnt", async () => {
    const [m] = await asUser(t.db, u.alice, (tx) =>
      tx.query<{ project_role: string; can_view_financials: boolean }>(
        "select project_role, can_view_financials from project_members where project_id = $1",
        [project],
      ),
    );
    expect(m).toEqual({ project_role: "lead", can_view_financials: true });
    expect(await count(u.alice, "select 1 from project_phase_history where project_id = $1", [project])).toBe(1);
  });

  it("andere Firmen sehen das Projekt nicht und können es nicht ändern", async () => {
    expect(await count(u.bob, "select 1 from projects where id = $1", [project])).toBe(0);
    const updated = await asUser(t.db, u.bob, (tx) =>
      tx.query("update projects set title = 'gehackt' where id = $1 returning id", [project]),
    );
    expect(updated).toHaveLength(0);
  });

  it("einfache Mitglieder dürfen keine Projekte anlegen", async () => {
    await expect(
      asUser(t.db, u.carol, (tx) =>
        tx.query("insert into projects (company_id, title, project_type) values ($1, 'X', 'short')", [alpha]),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("Projekte können nicht in eine andere Firma verschoben werden", async () => {
    await expect(
      asUser(t.db, u.alice, (tx) => tx.query("update projects set company_id = $1 where id = $2", [beta, project])),
    ).rejects.toThrow(/immutable|row-level security/);
  });

  it("Firmenmitglieder ohne Projektzugehörigkeit sehen das Projekt nicht", async () => {
    expect(await count(u.carol, "select 1 from projects where id = $1", [project])).toBe(0);
  });
});

describe("Finanzdaten", () => {
  it("sind nur mit ausdrücklichem Recht sichtbar", async () => {
    await asUser(t.db, u.alice, (tx) =>
      tx.query("insert into project_members (project_id, user_id, project_role) values ($1, $2, 'viewer')", [project, u.carol]),
    );
    expect(await count(u.carol, "select 1 from projects where id = $1", [project])).toBe(1);
    expect(await count(u.carol, "select 1 from project_financials where project_id = $1", [project])).toBe(0);

    await asUser(t.db, u.alice, (tx) =>
      tx.query("update project_members set can_view_financials = true where project_id = $1 and user_id = $2", [project, u.carol]),
    );
    expect(await count(u.carol, "select 1 from project_financials where project_id = $1", [project])).toBe(1);
  });

  it("Viewer können sich das Finanzrecht nicht selbst geben", async () => {
    await asUser(t.db, u.alice, (tx) =>
      tx.query("update project_members set can_view_financials = false where project_id = $1 and user_id = $2", [project, u.carol]),
    );
    await asUser(t.db, u.carol, (tx) =>
      tx.query("update project_members set can_view_financials = true where project_id = $1 and user_id = $2", [project, u.carol]),
    );
    expect(await count(u.carol, "select 1 from project_financials where project_id = $1", [project])).toBe(0);
  });

  it("andere Firmen sehen sie nie", async () => {
    expect(await count(u.bob, "select 1 from project_financials")).toBe(0);
  });
});

describe("Vermittlung", () => {
  let inquiry: string;

  beforeAll(async () => {
    provider = randomUUID();
    await asUser(t.db, u.erin, async (tx) => {
      const [src] = await tx.query<{ id: string }>("select id from data_sources where kind = 'self_service'");
      await tx.query(
        "insert into providers (id, company_id, display_name, managed_by, data_source_id) values ($1, $2, 'Gamma Versicherungen', 'self', $3)",
        [provider, gamma, src!.id],
      );
    });
    inquiry = randomUUID();
    await asUser(t.db, u.alice, async (tx) => {
      const [cat] = await tx.query<{ id: string }>("select id from service_categories where key = 'film_insurance'");
      const req = randomUUID();
      const match = randomUUID();
      await tx.query(
        "insert into requirements (id, project_id, title, service_category_id, origin) values ($1, $2, 'Filmversicherung', $3, 'rule')",
        [req, project, cat!.id],
      );
      await tx.query(
        "insert into matches (id, project_id, requirement_id, service_category_id, provider_id, score, engine_version) values ($1, $2, $3, $4, $5, 80, 'test')",
        [match, project, req, cat!.id, provider],
      );
      await tx.query(
        `insert into inquiries (id, match_id, project_id, provider_id, sender_user_id, shared_fields, shared_snapshot)
         values ($1, $2, $3, $4, $5, '{project_type,countries}', '{"project_type":"feature","countries":["DE","ES"]}')`,
        [inquiry, match, project, provider, u.alice],
      );
    });
  });

  it("Anbieter können ihr Profil nur für die eigene Firma anlegen", async () => {
    await expect(
      asUser(t.db, u.bob, async (tx) => {
        const [src] = await tx.query<{ id: string }>("select id from data_sources limit 1");
        await tx.query(
          "insert into providers (company_id, display_name, managed_by, data_source_id) values ($1, 'Fake', 'self', $2)",
          [gamma, src!.id],
        );
      }),
    ).rejects.toThrow(/row-level security/);
  });

  it("Entwürfe sind für den Anbieter unsichtbar", async () => {
    expect(await count(u.erin, "select 1 from inquiries where id = $1", [inquiry])).toBe(0);
  });

  it("gesendete Anfragen sieht der Anbieter – aber nie das Projekt oder die Finanzen", async () => {
    await asUser(t.db, u.alice, (tx) => tx.query("update inquiries set status = 'sent', sent_at = now() where id = $1", [inquiry]));
    expect(await count(u.erin, "select 1 from inquiries where id = $1", [inquiry])).toBe(1);
    expect(await count(u.erin, "select 1 from projects where id = $1", [project])).toBe(0);
    expect(await count(u.erin, "select 1 from project_financials")).toBe(0);
    expect(await count(u.erin, "select 1 from requirements where project_id = $1", [project])).toBe(0);
  });

  it("unbeteiligte Firmen sehen die Anfrage nicht", async () => {
    expect(await count(u.bob, "select 1 from inquiries")).toBe(0);
  });
});

describe("Audit-Log", () => {
  it("kann nicht direkt beschrieben oder verändert werden", async () => {
    await expect(
      asUser(t.db, u.alice, (tx) => tx.query("insert into audit_log (action) values ('fake')")),
    ).rejects.toThrow(/permission denied/);
    await expect(asUser(t.db, u.alice, (tx) => tx.query("delete from audit_log"))).rejects.toThrow(/permission denied/);
  });

  it("Einträge entstehen über app.write_audit mit dem Akteur aus dem Kontext", async () => {
    await asUser(t.db, u.alice, (tx) =>
      tx.query("select app.write_audit('test.action', $1, 'company', $1, '{}'::jsonb, $2)", [alpha, u.bob]),
    );
    const [row] = await t.db.query<{ actor_user_id: string }>(
      "select actor_user_id from audit_log where action = 'test.action'",
    );
    expect(row!.actor_user_id).toBe(u.alice); // übergebener Akteur wird im Kontext ignoriert
  });

  it("fremde Firmen sehen keine Audit-Einträge", async () => {
    expect(await count(u.bob, "select 1 from audit_log where company_id = $1", [alpha])).toBe(0);
    expect(await count(u.alice, "select 1 from audit_log where company_id = $1", [alpha])).toBeGreaterThan(0);
  });
});

describe("Referenzdaten", () => {
  it("sind lesbar, aber nur für Plattform-Admins änderbar", async () => {
    expect(await count(u.alice, "select 1 from production_phases")).toBe(6);
    const changed = await asUser(t.db, u.alice, (tx) =>
      tx.query("update service_categories set name_de = 'X' where key = 'media_law' returning id"),
    );
    expect(changed).toHaveLength(0);
    const byAdmin = await asUser(t.db, u.admin, (tx) =>
      tx.query("update service_categories set description = 'geprüft' where key = 'media_law' returning id"),
    );
    expect(byAdmin).toHaveLength(1);
  });
});
