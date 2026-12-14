/**
 * Phase 7: Plan-Anzeige, Fristenliste fürs Dashboard, Vollständigkeit der Übersetzungen.
 */
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Tx } from "../src/infra/db/context";
import { getCompanyPlan, parseFeatures } from "../src/domain/plans/service";
import { attentionItems, createRequirement } from "../src/domain/needs/service";
import { createProject } from "../src/domain/projects/service";
import { de } from "../src/i18n/messages/de";
import { en } from "../src/i18n/messages/en";
import { format, plural } from "../src/i18n/config";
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

beforeAll(async () => {
  t = await createTestDb();
  alice = await createUser(t.db, "alice@example.com");
  bob = await createUser(t.db, "bob@example.com");
  company = await createCompanyAs(t.db, alice, "Nordlicht Film");
});
afterAll(() => t.close());

describe("Plan", () => {
  it("neue Firmen haben Free mit einem aktiven Projekt", async () => {
    const plan = await as(alice, (tx) => getCompanyPlan(tx, company));
    expect(plan).toMatchObject({ key: "free", activeProjects: 0, atLimit: false });
    expect(plan.features.maxActiveProjects).toBe(1);
  });

  it("meldet das erreichte Limit, sobald ein Projekt aktiv ist", async () => {
    projectId = await as(alice, (tx) =>
      createProject(tx, { userId: alice, companyId: company }, {
        title: "Sommernacht",
        projectType: "feature",
        genres: [],
        phase: "pre_production",
        countries: [{ code: "DE", role: "primary" }],
        locations: [],
        budgetBand: "open",
        distributionChannels: [],
      }),
    );
    const plan = await as(alice, (tx) => getCompanyPlan(tx, company));
    expect(plan).toMatchObject({ activeProjects: 1, atLimit: true });
  });

  it("verrät Fremden nichts über die Nutzung", async () => {
    const plan = await as(bob, (tx) => getCompanyPlan(tx, company));
    expect(plan.activeProjects).toBe(0);
  });

  it("liest Funktionen robust aus plans.features", () => {
    expect(parseFeatures({ max_active_projects: 10, advanced_management: true })).toEqual({ maxActiveProjects: 10, advancedManagement: true });
    expect(parseFeatures({})).toEqual({ maxActiveProjects: null, advancedManagement: false });
    expect(parseFeatures({ max_active_projects: "viele" })).toEqual({ maxActiveProjects: null, advancedManagement: false });
  });
});

describe("Fristen und meine Aufgaben", () => {
  it("zeigt Überfälliges, bald Fälliges und mir Zugewiesenes, sonst nichts", async () => {
    const ctx = { userId: alice };
    await as(alice, async (tx) => {
      await createRequirement(tx, ctx, projectId, { title: "Überfällig", kind: "task", dueDate: "2026-11-01" });
      await createRequirement(tx, ctx, projectId, { title: "Bald fällig", kind: "task", dueDate: "2026-11-30" });
      await createRequirement(tx, ctx, projectId, { title: "Später", kind: "task", dueDate: "2027-03-01" });
      await createRequirement(tx, ctx, projectId, { title: "Ohne Frist, meins", kind: "task", assigneeUserId: alice });
      await createRequirement(tx, ctx, projectId, { title: "Ohne Frist", kind: "task" });
    });
    const items = await as(alice, (tx) => attentionItems(tx, ctx, company, "2026-11-21"));
    expect(items.map((i) => i.title)).toEqual(["Überfällig", "Bald fällig", "Ohne Frist, meins"]);
    expect(items[0]).toMatchObject({ overdue: true, projectTitle: "Sommernacht" });
    expect(items[2]).toMatchObject({ mine: true, overdue: false });
  });

  it("Fremde sehen keine Aufgaben der Firma", async () => {
    expect(await as(bob, (tx) => attentionItems(tx, { userId: bob }, company, "2026-11-21"))).toEqual([]);
  });
});

describe("Übersetzungen", () => {
  const leaves = (o: object, prefix = ""): [string, string][] =>
    Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [[`${prefix}${k}`, v] as [string, string]] : leaves(v as object, `${prefix}${k}.`)));

  it("Englisch hat dieselben Schlüssel wie Deutsch und keine leeren Texte", () => {
    const d = leaves(de), e = leaves(en);
    expect(e.map(([k]) => k)).toEqual(d.map(([k]) => k));
    for (const [k, v] of e) expect(v.trim(), k).not.toBe("");
  });

  it("Platzhalter stimmen in beiden Sprachen überein", () => {
    const ph = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((x) => x[1]).sort();
    const e = new Map(leaves(en));
    for (const [k, v] of leaves(de)) expect(ph(e.get(k)!), k).toEqual(ph(v));
  });

  it("format und plural ersetzen Platzhalter", () => {
    expect(format("{n} von {max}", { n: 1, max: 10 })).toBe("1 von 10");
    expect(format("Hallo {name}")).toBe("Hallo {name}");
    expect(plural(1, { one: "{n} Projekt", other: "{n} Projekte" })).toBe("1 Projekt");
    expect(plural(3, { one: "{n} Projekt", other: "{n} Projekte" })).toBe("3 Projekte");
  });
});
