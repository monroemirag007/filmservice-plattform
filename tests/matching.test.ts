/**
 * Phase 6 – Abnahmekriterium: Bedarf → Match → Anfrage → Antwort,
 * und der Anbieter sieht ausschließlich den freigegebenen Snapshot.
 */
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Tx } from "../src/infra/db/context";
import { randomBytes } from "node:crypto";
import { keyringFrom } from "../src/infra/crypto/fields";
import { scoreProvider } from "../src/domain/matching/engine";
import {
  closeInquiry,
  findCandidates,
  getInquiry,
  listInquiries,
  markViewed,
  postMessage,
  respond,
  sendInquiry,
} from "../src/domain/matching/service";
import { createRequirement, listRequirements } from "../src/domain/needs/service";
import { addProjectMember, createProject, getProject } from "../src/domain/projects/service";
import { reviewProvider, saveCuratedProvider, saveOwnProfile } from "../src/domain/providers/service";
import { createCompanyAs, createTestDb, createUser, type TestDb } from "./helpers/db";

let t: TestDb;
let admin: string, ida: string, bob: string, kanzleiUser: string, fremd: string;
let company: string, kanzleiCompany: string, projectId: string, requirementId: string;
let kanzlei: string, kuratiert: string, nurFrankreich: string, inquiryId: string;
let cat: Record<string, string>;
const keyring = keyringFrom(randomBytes(32).toString("base64"));
const errText = (e: unknown) => {
  const x = e as { message?: string; cause?: { message?: string } };
  return `${x.message ?? ""} ${x.cause?.message ?? ""}`;
};

async function as<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return t.orm.transaction(async (tx) => {
    await tx.execute(sql`set local role app_rw`);
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
    return fn(tx as unknown as Tx);
  }) as Promise<T>;
}
const ALL = ["identity", "qualification", "industry_relevance", "legal_compliance", "collaboration"] as const;

beforeAll(async () => {
  t = await createTestDb();
  admin = await createUser(t.db, "admin@example.com", { platformAdmin: true });
  ida = await createUser(t.db, "ida@nordlicht.example");
  bob = await createUser(t.db, "bob@nordlicht.example");
  kanzleiUser = await createUser(t.db, "kanzlei@klar.example");
  fremd = await createUser(t.db, "fremd@example.com");
  company = await createCompanyAs(t.db, ida, "Nordlicht Film");
  kanzleiCompany = await createCompanyAs(t.db, kanzleiUser, "Kanzlei Klar", "provider");
  await createCompanyAs(t.db, fremd, "Andere Produktion");
  await t.db.query("insert into company_memberships (company_id, user_id, role, accepted_at) values ($1, $2, 'member', now())", [company, bob]);
  cat = Object.fromEntries((await t.db.query<{ id: string; key: string }>("select id, key from service_categories")).map((c) => [c.key, c.id]));

  // Anbieter: Kanzlei mit Konto (DE+ES, verifiziert, Spielfilm), kuratiert ohne Konto (nur DE), nur Frankreich
  kanzlei = await as(kanzleiUser, (tx) =>
    saveOwnProfile(tx, { userId: kanzleiUser, companyId: kanzleiCompany }, {
      displayName: "Kanzlei Klar",
      contactEmail: "anfragen@klar.example",
      services: [{ categoryId: cat.coproduction_agreement!, projectTypes: ["feature"] }],
      regions: [{ countryCode: "DE" }, { countryCode: "ES" }],
    }),
  );
  await as(admin, (tx) => reviewProvider(tx, { userId: admin }, kanzlei, { basis: [...ALL], status: "verified", active: true, isPartner: false }));
  kuratiert = await as(admin, (tx) =>
    saveCuratedProvider(tx, { userId: admin }, {
      displayName: "Medienrecht Generalist",
      contactEmail: "info@generalist.example",
      services: [{ categoryId: cat.media_law! }],
      regions: [{ countryCode: "DE" }],
    }),
  );
  await as(admin, (tx) => reviewProvider(tx, { userId: admin }, kuratiert, { basis: [], status: "unverified", active: true, isPartner: true }));
  nurFrankreich = await as(admin, (tx) =>
    saveCuratedProvider(tx, { userId: admin }, {
      displayName: "Avocats Paris",
      contactEmail: "contact@paris.example",
      services: [{ categoryId: cat.coproduction_agreement! }],
      regions: [{ countryCode: "FR" }],
    }),
  );
  await as(admin, (tx) => reviewProvider(tx, { userId: admin }, nurFrankreich, { basis: [], status: "unverified", active: true, isPartner: false }));

  projectId = await as(ida, (tx) =>
    createProject(tx, { userId: ida, companyId: company, keyring }, {
      title: "Sommernacht – geheimer Arbeitstitel",
      projectType: "feature",
      genres: ["drama"],
      description: "Vertrauliche Inhaltsangabe",
      phase: "pre_production",
      countries: [{ code: "DE", role: "primary" }, { code: "ES", role: "coproduction" }],
      locations: [{ countryCode: "ES", city: "Sevilla" }],
      plannedStart: "2027-05-01",
      plannedEnd: "2027-07-15",
      budgetBand: "500k_1m",
      distributionChannels: ["cinema"],
    }, { financingStatus: "partial", budgetTotal: 812345 }),
  );
  await as(ida, (tx) => addProjectMember(tx, { userId: ida }, projectId, { userId: bob, role: "editor" }));
  await as(ida, (tx) => createRequirement(tx, { userId: ida }, projectId, { kind: "requirement", title: "Koproduktionsvertrag DE/ES", serviceCategoryId: cat.coproduction_agreement! }));
  requirementId = (await as(ida, (tx) => listRequirements(tx, projectId)))[0]!.id;
});
afterAll(() => t.close());

describe("Matching-Engine", () => {
  const target = { categoryId: "c-sub", parentCategoryId: "c-parent" };
  const project = { projectType: "feature", countries: [{ code: "DE", role: "primary" }, { code: "ES", role: "coproduction" }] };
  const base = { verificationStatus: "verified", sourceUpdatedAt: new Date(), services: [{ categoryId: "c-sub", projectTypes: ["feature"] }], regions: [{ countryCode: "DE", remotePossible: false }, { countryCode: "ES", remotePossible: false }] };

  it("Höchstwert: genaue Leistung, alle Länder, verifiziert, spezialisiert, aktuell", () => {
    expect(scoreProvider(target, project, base)!.score).toBe(100);
  });
  it("Oberbereich statt genauer Leistung gibt weniger Punkte", () => {
    expect(scoreProvider(target, project, { ...base, services: [{ categoryId: "c-parent", projectTypes: ["feature"] }] })!.score).toBe(95);
  });
  it("ohne passende Region und ohne Remote kein Treffer, mit Remote reduziert", () => {
    const fr = { ...base, regions: [{ countryCode: "FR", remotePossible: false }] };
    expect(scoreProvider(target, project, fr)).toBeNull();
    expect(scoreProvider(target, project, { ...fr, regions: [{ countryCode: "FR", remotePossible: true }] })!.reasons).toContain("arbeitet auch aus der Ferne");
  });
  it("jeder Punkt ist begründet", () => {
    expect(scoreProvider(target, project, base)!.reasons).toEqual(
      expect.arrayContaining(["bietet genau diese Leistung an", "deckt alle Projektländer ab", "verifiziert nach allen fünf Kriterien", "auf diese Projektart spezialisiert"]),
    );
  });
});

describe("Bedarf → Match", () => {
  it("findet passende Anbieter, sortiert nach Punktzahl; falsche Region fällt heraus", async () => {
    const r = await as(ida, (tx) => findCandidates(tx, { userId: ida }, projectId, requirementId));
    expect(r.candidates.map((c) => c.provider.displayName)).toEqual(["Kanzlei Klar", "Medienrecht Generalist"]);
    expect(r.candidates[0]!.score).toBe(100);
    expect(r.candidates[1]!.score).toBeLessThan(60); // Partnerstatus bringt keinen Vorteil (E9)
    expect(r.candidates.some((c) => c.provider.id === nurFrankreich)).toBe(false);
  });
});

describe("Match → Anfrage (Freigabe)", () => {
  it("Bearbeitung (nicht Leitung) darf keine Anfragen senden", async () => {
    await expect(
      as(bob, (tx) => sendInquiry(tx, { userId: bob }, { projectId, requirementId, providerId: kanzlei, message: "Bitte um Angebot für den Koproduktionsvertrag.", confirmed: true })),
    ).rejects.toThrow(/Projektleitung/);
  });

  it("ohne Bestätigung der Freigabe wird nichts gesendet", async () => {
    await expect(
      as(ida, (tx) => sendInquiry(tx, { userId: ida }, { projectId, requirementId, providerId: kanzlei, message: "Bitte um Angebot.", confirmed: false as true })),
    ).rejects.toThrow(/bestätige/);
  });

  it("sendet nur die freigegebenen Angaben – Budget, Titel, Beschreibung standardmäßig nicht", async () => {
    const res = await as(ida, (tx) =>
      sendInquiry(tx, { userId: ida }, {
        projectId,
        requirementId,
        providerId: kanzlei,
        fields: ["project_type", "phase", "countries", "period", "contact_email"],
        message: "Wir suchen Unterstützung beim Koproduktionsvertrag zwischen DE und ES.",
        confirmed: true,
      }),
    );
    inquiryId = res.id;
    const [row] = await t.db.query<{ s: unknown; status: string }>("select shared_snapshot s, status from inquiries where id = $1", [inquiryId]);
    const json = JSON.stringify(row!.s);
    expect(row!.status).toBe("sent");
    expect(json).toContain("Spielfilm");
    expect(json).toContain("Spanien");
    expect(json).toContain("ida@nordlicht.example");
    for (const secret of ["geheimer Arbeitstitel", "Vertrauliche Inhaltsangabe", "500.000", "812345", "812.345", "Sevilla"]) {
      expect(json).not.toContain(secret);
    }
    expect(res.notifications).toHaveLength(1);
    expect(res.notifications[0]!.to).toBe("anfragen@klar.example");
    expect(res.notifications[0]!.text).toContain(`/inquiries/${inquiryId}`);
  });

  it("die Anforderung wechselt auf „in Arbeit“, doppelte Anfragen werden verhindert", async () => {
    const req = (await as(ida, (tx) => listRequirements(tx, projectId)))[0]!;
    expect(req.status).toBe("in_progress");
    await expect(
      as(ida, (tx) => sendInquiry(tx, { userId: ida }, { projectId, requirementId, providerId: kanzlei, message: "Noch einmal bitte.", confirmed: true })),
    ).rejects.toThrow(/bereits eine Anfrage/);
  });

  it("Anbieter ohne Konto bekommen die Anfrage per E-Mail mit Antwortweg", async () => {
    const res = await as(ida, (tx) =>
      sendInquiry(tx, { userId: ida }, { projectId, requirementId, providerId: kuratiert, fields: ["contact_email"], message: "Bitte um ein kurzes Angebot.", confirmed: true }),
    );
    expect(res.notifications[0]!.to).toBe("info@generalist.example");
    expect(res.notifications[0]!.text).toMatch(/antworte direkt an ida@nordlicht\.example/);
  });
});

describe("Anfrage → Antwort (Anbieterseite)", () => {
  it("der Anbieter sieht die Anfrage im Posteingang, aber nie das Projekt", async () => {
    const inbox = await as(kanzleiUser, (tx) => listInquiries(tx, { providerCompanyId: kanzleiCompany }));
    expect(inbox).toHaveLength(1);
    expect(inbox[0]!.projectTitle).toBeNull();
    const i = await as(kanzleiUser, (tx) => getInquiry(tx, { userId: kanzleiUser }, inquiryId));
    expect(i).toMatchObject({ side: "provider", projectTitle: null });
    expect(i!.snapshot.fields.map((f) => f.key)).toEqual(["requirement", "project_type", "phase", "countries", "period"]);
    expect(await as(kanzleiUser, (tx) => getProject(tx, { userId: kanzleiUser }, projectId))).toBeNull();
    const fin = await as(kanzleiUser, (tx) => tx.execute(sql`select 1 from project_financials`));
    expect(Array.isArray(fin) ? fin : (fin as unknown as { rows: unknown[] }).rows).toHaveLength(0);
  });

  it("unbeteiligte Firmen sehen die Anfrage nicht", async () => {
    expect(await as(fremd, (tx) => getInquiry(tx, { userId: fremd }, inquiryId))).toBeNull();
  });

  it("Öffnen markiert als gesehen; der Anbieter kann freigegebene Daten nicht ändern oder abschließen", async () => {
    await as(kanzleiUser, (tx) => markViewed(tx, { userId: kanzleiUser }, inquiryId));
    const e1 = await as(kanzleiUser, (tx) => tx.execute(sql`update inquiries set shared_snapshot = '{}'::jsonb where id = ${inquiryId}`)).catch((e) => e);
    expect(errText(e1)).toMatch(/immutable/);
    const e2 = await as(kanzleiUser, (tx) => tx.execute(sql`update inquiries set status = 'closed', outcome = 'won' where id = ${inquiryId}`)).catch((e) => e);
    expect(errText(e2)).toMatch(/only respond/);
    await expect(as(kanzleiUser, (tx) => closeInquiry(tx, { userId: kanzleiUser }, inquiryId, { outcome: "won" }))).rejects.toThrow(/Projektleitung/);
  });

  it("die Produktion kann nicht anstelle des Anbieters antworten", async () => {
    const e = await as(ida, (tx) => tx.execute(sql`update inquiries set status = 'accepted' where id = ${inquiryId}`)).catch((x) => x);
    expect(errText(e)).toMatch(/only the provider/);
  });

  it("Annehmen mit Nachricht benachrichtigt die Absenderin", async () => {
    const res = await as(kanzleiUser, (tx) => respond(tx, { userId: kanzleiUser }, inquiryId, "accepted", "Gern, wir melden uns mit einem Angebot."));
    expect(res.notifications[0]).toMatchObject({ to: "ida@nordlicht.example" });
    const i = await as(ida, (tx) => getInquiry(tx, { userId: ida }, inquiryId));
    expect(i).toMatchObject({ status: "accepted", side: "project", projectTitle: "Sommernacht – geheimer Arbeitstitel" });
    expect(i!.messages.map((m) => m.body)).toEqual(["Gern, wir melden uns mit einem Angebot."]);
  });

  it("Nachrichten auf beiden Seiten; danach „im Kontakt“", async () => {
    await as(ida, (tx) => postMessage(tx, { userId: ida }, inquiryId, "Danke! Wann passt ein Telefonat?"));
    await as(kanzleiUser, (tx) => postMessage(tx, { userId: kanzleiUser }, inquiryId, "Donnerstag 10 Uhr?"));
    const i = await as(kanzleiUser, (tx) => getInquiry(tx, { userId: kanzleiUser }, inquiryId));
    expect(i!.status).toBe("in_contact");
    expect(i!.messages).toHaveLength(3);
  });

  it("Abschluss „beauftragt“ markiert die Vermittlung als provisionsrelevant; danach keine Nachrichten mehr", async () => {
    await as(ida, (tx) => closeInquiry(tx, { userId: ida }, inquiryId, { outcome: "won", rating: 5, comment: "Schnell und kompetent" }));
    const [row] = await t.db.query<{ status: string; outcome: string; commission_eligible: boolean; fb: { rating: number } }>(
      "select status, outcome, commission_eligible, customer_feedback fb from inquiries where id = $1",
      [inquiryId],
    );
    expect(row).toMatchObject({ status: "closed", outcome: "won", commission_eligible: true, fb: { rating: 5 } });
    await expect(as(kanzleiUser, (tx) => postMessage(tx, { userId: kanzleiUser }, inquiryId, "Noch etwas"))).rejects.toThrow(/beendet/);
  });
});
