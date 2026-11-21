/**
 * Bedarfserkennung (Phase 4): Regelwerk, Abnahmekriterium "Briefbeispiel", Versionierung, Vorschläge.
 */
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Tx } from "../src/infra/db/context";
import { detectNeeds, matchRule, type ProjectFacts } from "../src/domain/needs/rules";
import { loadRuleFile, syncRules } from "../src/domain/needs/sync";
import { companyNeedsOverview, decideSuggestion, getNeeds, loadActiveRules, setRequirementStatus } from "../src/domain/needs/service";
import { addProjectMember, changePhase, createProject } from "../src/domain/projects/service";
import { createCompanyAs, createTestDb, createUser, type TestDb } from "./helpers/db";

let t: TestDb;
let alice: string, bob: string, company: string, projectId: string;

async function as<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return t.orm.transaction(async (tx) => {
    await tx.execute(sql`set local role app_rw`);
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
    return fn(tx as unknown as Tx);
  }) as Promise<T>;
}

/** Das Beispiel aus dem Master-Brief */
const brief: ProjectFacts = {
  phase: "pre_production",
  projectType: "feature",
  countries: ["DE", "ES"],
  budgetBand: "500k_1m", // 800.000 €
  hasLocations: true,
  genres: [],
  distributionChannels: [],
};

beforeAll(async () => {
  t = await createTestDb();
  await syncRules(t.db, await loadRuleFile());
  alice = await createUser(t.db, "alice@example.com");
  bob = await createUser(t.db, "bob@example.com");
  company = await createCompanyAs(t.db, alice, "Nordlicht Film");
  await t.db.query("insert into company_memberships (company_id, user_id, role, accepted_at) values ($1, $2, 'member', now())", [company, bob]);
});
afterAll(() => t.close());

describe("Regelwerk", () => {
  it("die Regeldatei ist gültig und verweist nur auf existierende Kategorien", async () => {
    const rules = await loadRuleFile();
    expect(rules.length).toBeGreaterThanOrEqual(30);
    const active = await as(alice, (tx) => loadActiveRules(tx));
    expect(active).toHaveLength(rules.length);
  });

  it("Abnahmekriterium: das Briefbeispiel erkennt die sechs genannten Bedarfe", async () => {
    const rules = await as(alice, (tx) => loadActiveRules(tx));
    const cats = detectNeeds(brief, rules).map((n) => n.serviceCategoryKey);
    expect(cats).toEqual(
      expect.arrayContaining([
        "tax_advice_international", // Internationale Steuerberatung
        "coproduction_agreement", // Medienrechtliche Beratung
        "film_insurance", // Filmversicherung
        "location_management", // Location Management
        "permits", // Drehgenehmigungen
        "production_coordination", // Produktionskoordination
      ]),
    );
  });

  it("jeder Vorschlag erklärt, warum er erscheint", async () => {
    const rules = await as(alice, (tx) => loadActiveRules(tx));
    for (const n of detectNeeds(brief, rules)) {
      expect(n.rationale.length).toBeGreaterThan(20);
      expect(n.matched.length).toBeGreaterThan(0);
    }
  });

  it("fasst mehrere Regeln derselben Kategorie zu einem Vorschlag zusammen", async () => {
    const rules = await as(alice, (tx) => loadActiveRules(tx));
    const needs = detectNeeds({ ...brief, phase: "post_production", distributionChannels: ["festival"] }, rules);
    expect(needs.filter((n) => n.serviceCategoryKey === "subtitles_dubbing")).toHaveLength(1);
  });

  it("„Budget noch offen“ erfüllt keine Budgetbedingung", () => {
    expect(matchRule({ budget_band_gte: "100k_500k" }, { ...brief, budgetBand: "open" })).toBeNull();
    expect(matchRule({ budget_band_gte: "100k_500k" }, brief)).toEqual(["budget"]);
    expect(matchRule({ budget_band_lte: "100k_500k" }, brief)).toBeNull();
  });

  it("ein Land in zwei Rollen zählt als ein Land", () => {
    expect(matchRule({ country_count_gte: 2 }, { ...brief, countries: ["ES", "ES"] })).toBeNull();
  });

  it("Einspielen ist idempotent und versioniert inhaltliche Änderungen", async () => {
    const file = await loadRuleFile();
    expect((await syncRules(t.db, file)).unchanged).toBe(file.length);
    const changed = file.map((r) => (r.key === "pre-insurance" ? { ...r, priority: 2 as const } : r));
    const report = await syncRules(t.db, changed);
    expect(report.updated).toEqual(["pre-insurance"]);
    const [row] = await t.db.query<{ version: number }>("select version from need_rules where key = 'pre-insurance'");
    expect(row!.version).toBe(2);
    const without = file.filter((r) => r.key !== "dist-marketing");
    expect((await syncRules(t.db, without)).deactivated).toEqual(["dist-marketing"]);
    await syncRules(t.db, file); // Ausgangszustand
  });

  it("speichert Bedingungen als JSON-Objekt, nicht doppelt kodiert (Regression 21.11.2026)", async () => {
    const [row] = await t.db.query<{ n: number }>("select count(*)::int as n from need_rules where jsonb_typeof(conditions) <> 'object'");
    expect(row!.n).toBe(0);
  });

  it("nur Plattform-Admins dürfen Regeln im Benutzerkontext ändern", async () => {
    const res = (await as(alice, (tx) => tx.execute(sql`update need_rules set priority = 3 returning id`))) as unknown;
    const rows = Array.isArray(res) ? res : (res as { rows: unknown[] }).rows;
    expect(rows).toHaveLength(0);
  });
});

describe("Vorschläge im Projekt", () => {
  beforeAll(async () => {
    projectId = await as(alice, (tx) =>
      createProject(tx, { userId: alice, companyId: company }, {
        title: "Sommernacht",
        projectType: "feature",
        genres: ["drama"],
        phase: "pre_production",
        countries: [{ code: "DE", role: "primary" }, { code: "ES", role: "coproduction" }],
        locations: [{ countryCode: "ES", city: "Sevilla" }],
        budgetBand: "500k_1m",
        distributionChannels: ["cinema"],
      }),
    );
    await as(alice, (tx) => addProjectMember(tx, { userId: alice }, projectId, { userId: bob, role: "viewer" }));
  });

  it("zeigt Vorschläge passend zur Phase", async () => {
    const n = await as(alice, (tx) => getNeeds(tx, { userId: alice }, projectId));
    const keys = n!.suggestions.map((s) => s.serviceCategoryKey);
    expect(keys).toContain("film_insurance");
    expect(keys).not.toContain("editing"); // Postproduktion kommt später
  });

  it("Übernehmen erzeugt eine offene Anforderung mit Regel und Version", async () => {
    const n = await as(alice, (tx) => getNeeds(tx, { userId: alice }, projectId));
    const ins = n!.suggestions.find((s) => s.serviceCategoryKey === "film_insurance")!;
    await as(alice, (tx) => decideSuggestion(tx, { userId: alice }, projectId, ins.ruleId, "accept"));
    const after = await as(alice, (tx) => getNeeds(tx, { userId: alice }, projectId));
    expect(after!.suggestions.some((s) => s.ruleId === ins.ruleId)).toBe(false);
    expect(after!.requirements.find((r) => r.ruleId === ins.ruleId)).toMatchObject({
      status: "open",
      origin: "rule",
      ruleVersion: ins.ruleVersion, // aktuelle Version der Regel zum Zeitpunkt der Übernahme
      phaseKey: "pre_production",
      serviceCategoryName: "Filmversicherung",
    });
  });

  it("Verwerfen blendet den Vorschlag dauerhaft aus", async () => {
    const n = await as(alice, (tx) => getNeeds(tx, { userId: alice }, projectId));
    const cast = n!.suggestions.find((s) => s.serviceCategoryKey === "casting")!;
    await as(alice, (tx) => decideSuggestion(tx, { userId: alice }, projectId, cast.ruleId, "dismiss"));
    await expect(as(alice, (tx) => decideSuggestion(tx, { userId: alice }, projectId, cast.ruleId, "accept"))).rejects.toThrow(
      /gilt nicht mehr/,
    );
  });

  it("Lesezugriff darf Vorschläge nicht übernehmen", async () => {
    const n = await as(bob, (tx) => getNeeds(tx, { userId: bob }, projectId));
    expect(n!.suggestions.length).toBeGreaterThan(0);
    await expect(
      as(bob, (tx) => decideSuggestion(tx, { userId: bob }, projectId, n!.suggestions[0]!.ruleId, "accept")),
    ).rejects.toThrow(/Berechtigung/);
  });

  it("nach dem Phasenwechsel erscheinen die Bedarfe der neuen Phase", async () => {
    await as(alice, (tx) => changePhase(tx, { userId: alice }, projectId, "post_production"));
    const n = await as(alice, (tx) => getNeeds(tx, { userId: alice }, projectId));
    const keys = n!.suggestions.map((s) => s.serviceCategoryKey);
    expect(keys).toEqual(expect.arrayContaining(["editing", "music_licensing", "dcp_mastering"]));
    expect(keys).not.toContain("permits");
    // Die übernommene Versicherung bleibt als Anforderung erhalten
    expect(n!.requirements.some((r) => r.serviceCategoryName === "Filmversicherung")).toBe(true);
  });

  it("Dashboard zählt offene Anforderungen", async () => {
    const n = await as(alice, (tx) => getNeeds(tx, { userId: alice }, projectId));
    const ins = n!.requirements.find((r) => r.serviceCategoryName === "Filmversicherung")!;
    let o = await as(alice, (tx) => companyNeedsOverview(tx, { userId: alice }, company));
    expect(o.openCount).toBe(1);
    await as(alice, (tx) => setRequirementStatus(tx, { userId: alice }, projectId, ins.id, "done"));
    o = await as(alice, (tx) => companyNeedsOverview(tx, { userId: alice }, company));
    expect(o.openCount).toBe(0);
    expect(o.perProject[0]!.suggestions.length).toBeGreaterThan(0);
  });
});
