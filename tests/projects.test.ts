/**
 * Projekt-Service (Phase 3) gegen die migrierte Datenbank – im selben Kontext wie die App
 * (Rolle app_rw + app.user_id), also mit allen RLS-Policies und Triggern.
 */
import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Tx } from "../src/infra/db/context";
import { keyringFrom } from "../src/infra/crypto/fields";
import { DomainError } from "../src/domain/shared/errors";
import {
  addProjectMember,
  changePhase,
  createProject,
  getFinancials,
  getProject,
  listProjects,
  setStatus,
  updateProjectMember,
} from "../src/domain/projects/service";
import type { ProjectInput } from "../src/domain/projects/schemas";
import { createCompanyAs, createTestDb, createUser, type TestDb } from "./helpers/db";

let t: TestDb;
const keyring = keyringFrom(randomBytes(32).toString("base64"));
let alice: string, bob: string, carol: string, outsider: string, company: string, projectId: string;

async function as<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return t.orm.transaction(async (tx) => {
    await tx.execute(sql`set local role app_rw`);
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
    return fn(tx as unknown as Tx);
  }) as Promise<T>;
}

const sommernacht: ProjectInput = {
  title: "Sommernacht",
  projectType: "feature",
  genres: ["drama", "historical"],
  description: "Koproduktion über einen Sommer in Andalusien",
  phase: "pre_production",
  countries: [
    { code: "de", role: "primary" },
    { code: "ES", role: "coproduction" },
    { code: "ES", role: "shooting" },
  ],
  locations: [{ countryCode: "ES", region: "Andalusien", city: "Sevilla", description: "" }],
  plannedStart: "2027-05-01",
  plannedEnd: "2027-07-15",
  budgetBand: "500k_1m",
  distributionChannels: ["cinema", "festival"],
};

beforeAll(async () => {
  t = await createTestDb();
  alice = await createUser(t.db, "alice@example.com");
  bob = await createUser(t.db, "bob@example.com");
  carol = await createUser(t.db, "carol@example.com");
  outsider = await createUser(t.db, "outsider@example.com");
  company = await createCompanyAs(t.db, alice, "Nordlicht Film");
  await t.db.query(
    "insert into company_memberships (company_id, user_id, role, accepted_at) values ($1, $2, 'member', now()), ($1, $3, 'admin', now())",
    [company, bob, carol],
  );
});
afterAll(() => t.close());

describe("Projekt anlegen", () => {
  it("legt Projekt mit Ländern, Drehorten und verschlüsseltem Budget an", async () => {
    projectId = await as(alice, (tx) =>
      createProject(tx, { userId: alice, companyId: company, keyring }, sommernacht, {
        financingStatus: "partial",
        budgetTotal: "800.000",
      }),
    );
    const p = await as(alice, (tx) => getProject(tx, { userId: alice }, projectId));
    expect(p).toMatchObject({
      title: "Sommernacht",
      genres: ["drama", "historical"],
      phaseKey: "pre_production",
      budgetBand: "500k_1m",
      distributionChannels: ["cinema", "festival"],
      access: { role: "lead", canManage: true, canViewFinancials: true },
    });
    expect(p!.countries).toEqual(
      expect.arrayContaining([
        { code: "DE", role: "primary" },
        { code: "ES", role: "coproduction" },
        { code: "ES", role: "shooting" },
      ]),
    );
    expect(p!.locations[0]).toMatchObject({ countryCode: "ES", city: "Sevilla", description: null });
  });

  it("speichert das exakte Budget nur verschlüsselt", async () => {
    const [raw] = await t.db.query<{ budget_total_enc: string }>(
      "select budget_total_enc from project_financials where project_id = $1",
      [projectId],
    );
    expect(raw!.budget_total_enc).toMatch(/^v1:/);
    expect(raw!.budget_total_enc).not.toContain("800000");
    const fin = await as(alice, (tx) => getFinancials(tx, { userId: alice, keyring }, projectId));
    expect(fin).toEqual({ financingStatus: "partial", currency: "EUR", budgetTotal: 800000 });
  });

  it("protokolliert jeden Blick auf die Finanzen", async () => {
    const rows = await t.db.query("select 1 from audit_log where action = 'project.financials_viewed' and entity_id = $1", [projectId]);
    expect(rows.length).toBeGreaterThan(0);
  });

  it("verlangt genau ein Hauptland", async () => {
    const bad = { ...sommernacht, countries: [{ code: "DE", role: "coproduction" as const }] };
    await expect(as(alice, (tx) => createProject(tx, { userId: alice, companyId: company, keyring }, bad))).rejects.toThrow(
      /genau ein Hauptland/,
    );
  });
});

describe("Plan-Limit (Free = 1 aktives Projekt)", () => {
  it("verhindert ein zweites aktives Projekt mit verständlicher Meldung", async () => {
    const err = await as(alice, (tx) =>
      createProject(tx, { userId: alice, companyId: company, keyring }, { ...sommernacht, title: "Zweites" }),
    ).catch((e) => e);
    expect(err).toBeInstanceOf(DomainError);
    expect(err.message).toMatch(/1 aktives Projekt/);
  });

  it("erlaubt ein neues Projekt, wenn das alte pausiert ist", async () => {
    await as(alice, (tx) => setStatus(tx, { userId: alice }, projectId, "on_hold"));
    const second = await as(alice, (tx) =>
      createProject(tx, { userId: alice, companyId: company, keyring }, { ...sommernacht, title: "Zweites" }),
    );
    expect(second).toBeTruthy();
    // Reaktivieren des ersten scheitert jetzt am Limit
    await expect(as(alice, (tx) => setStatus(tx, { userId: alice }, projectId, "active"))).rejects.toThrow(/aktive/);
    const list = await as(alice, (tx) => listProjects(tx, company));
    expect(list.map((p) => p.status)).toEqual(["active", "on_hold"]);
  });
});

describe("Phasen", () => {
  it("schreibt beim Phasenwechsel den Verlauf", async () => {
    await as(alice, (tx) => changePhase(tx, { userId: alice }, projectId, "production"));
    const p = await as(alice, (tx) => getProject(tx, { userId: alice }, projectId));
    expect(p!.phaseKey).toBe("production");
    expect(p!.history.map((h) => h.phaseKey)).toEqual(["production", "pre_production"]);
    expect(p!.history[1]!.leftAt).not.toBeNull();
    expect(p!.history[0]!.leftAt).toBeNull();
  });
});

describe("Projektteam und Finanzrecht", () => {
  it("Mitglieder ohne Projektzugehörigkeit sehen das Projekt nicht", async () => {
    expect(await as(bob, (tx) => getProject(tx, { userId: bob }, projectId))).toBeNull();
    expect(await as(outsider, (tx) => getProject(tx, { userId: outsider }, projectId))).toBeNull();
  });

  it("Viewer ohne Finanzrecht sieht Projekt, aber keine Finanzen", async () => {
    await as(alice, (tx) => addProjectMember(tx, { userId: alice }, projectId, { userId: bob, role: "viewer" }));
    const p = await as(bob, (tx) => getProject(tx, { userId: bob }, projectId));
    expect(p!.access).toMatchObject({ role: "viewer", canEdit: false, canViewFinancials: false });
    expect(await as(bob, (tx) => getFinancials(tx, { userId: bob, keyring }, projectId))).toBeNull();
  });

  it("Viewer kann das Team nicht verwalten", async () => {
    await expect(
      as(bob, (tx) => updateProjectMember(tx, { userId: bob }, projectId, { userId: bob, role: "lead", canViewFinancials: true })),
    ).rejects.toThrow(/Projektleitung/);
  });

  it("Firmen-Admin ohne Finanzrecht kann es nicht vergeben", async () => {
    await expect(
      as(carol, (tx) =>
        updateProjectMember(tx, { userId: carol }, projectId, { userId: bob, role: "viewer", canViewFinancials: true }),
      ),
    ).rejects.toThrow(/Zugriff auf die Finanzen/);
  });

  it("die Projektleitung mit Finanzrecht kann es vergeben", async () => {
    await as(alice, (tx) =>
      updateProjectMember(tx, { userId: alice }, projectId, { userId: bob, role: "viewer", canViewFinancials: true }),
    );
    const fin = await as(bob, (tx) => getFinancials(tx, { userId: bob, keyring }, projectId));
    expect(fin?.budgetTotal).toBe(800000);
  });

  it("die letzte Projektleitung kann nicht herabgestuft werden", async () => {
    await expect(
      as(alice, (tx) =>
        updateProjectMember(tx, { userId: alice }, projectId, { userId: alice, role: "editor", canViewFinancials: true }),
      ),
    ).rejects.toThrow(/mindestens eine Projektleitung/);
  });
});
