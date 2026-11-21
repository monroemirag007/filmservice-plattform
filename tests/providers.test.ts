/**
 * Anbieter (Phase 5): Selbstpflege mit Freigabe, Schutz der Verifizierung, Sichtbarkeit, Import.
 */
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Tx } from "../src/infra/db/context";
import { CsvProviderSource, parseCsv } from "../src/domain/providers/sources";
import {
  getProvider,
  getProviderForCompany,
  importProviders,
  listCategories,
  listProviders,
  reviewProvider,
  saveCuratedProvider,
  saveOwnProfile,
  startAreaCoverage,
} from "../src/domain/providers/service";
import { START_AREAS } from "../src/domain/providers/start-areas";
import { createCompanyAs, createTestDb, createUser, type TestDb } from "./helpers/db";

let t: TestDb;
let admin: string, anbieterin: string, produzent: string, providerCompany: string, prodCompany: string, ownId: string;
let cat: Record<string, string>;

async function as<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return t.orm.transaction(async (tx) => {
    await tx.execute(sql`set local role app_rw`);
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
    return fn(tx as unknown as Tx);
  }) as Promise<T>;
}
const errText = (e: unknown) => { const x = e as { message?: string; cause?: { message?: string } }; return `${x.message ?? ""} ${x.cause?.message ?? ""}`; };
const rowsOf = (res: unknown) => (Array.isArray(res) ? res : (res as { rows: unknown[] }).rows);

const ALL = ["identity", "qualification", "industry_relevance", "legal_compliance", "collaboration"] as const;

beforeAll(async () => {
  t = await createTestDb();
  admin = await createUser(t.db, "admin@example.com", { platformAdmin: true });
  anbieterin = await createUser(t.db, "kanzlei@example.com");
  produzent = await createUser(t.db, "produktion@example.com");
  providerCompany = await createCompanyAs(t.db, anbieterin, "Kanzlei Klar", "provider");
  prodCompany = await createCompanyAs(t.db, produzent, "Nordlicht Film");
  cat = Object.fromEntries((await t.db.query<{ id: string; key: string }>("select id, key from service_categories")).map((c) => [c.key, c.id]));
});
afterAll(() => t.close());

const profile = () => ({
  displayName: "Kanzlei Klar – Medienrecht",
  description: "Koproduktionsverträge und Rechteklärung",
  website: "https://kanzlei-klar.example",
  contactEmail: "Kontakt@kanzlei-klar.example",
  services: [{ categoryId: cat.coproduction_agreement!, projectTypes: ["feature"] }, { categoryId: cat.music_licensing! }],
  regions: [{ countryCode: "de", remotePossible: true }],
  qualifications: [{ title: "Fachanwältin für Urheber- und Medienrecht", issuer: "RAK München" }],
});

describe("Selbstpflege durch Anbieter", () => {
  it("neues Profil wartet auf Freigabe und ist unsichtbar", async () => {
    ownId = await as(anbieterin, (tx) => saveOwnProfile(tx, { userId: anbieterin, companyId: providerCompany }, profile()));
    const own = await as(anbieterin, (tx) => getProviderForCompany(tx, providerCompany));
    expect(own).toMatchObject({ verificationStatus: "pending", active: false, managedBy: "self", contactEmail: "kontakt@kanzlei-klar.example" });
    expect(own!.source.kind).toBe("self_service");
    expect(own!.sourceUpdatedAt).not.toBeNull();
    expect(await as(produzent, (tx) => listProviders(tx))).toHaveLength(0);
    expect(await as(produzent, (tx) => getProvider(tx, ownId))).toBeNull();
  });

  it("Anbieter können sich nicht selbst verifizieren oder freischalten", async () => {
    await expect(
      as(anbieterin, (tx) => reviewProvider(tx, { userId: anbieterin }, ownId, { basis: [...ALL], status: "verified", active: true, isPartner: true })),
    ).rejects.toThrow(/nur die Plattform/);
    const e1 = await as(anbieterin, (tx) => tx.execute(sql`update providers set active = true where id = ${ownId}`)).catch((e) => e);
    expect(errText(e1)).toMatch(/only platform admins/);
  });

  it("Produktionsfirmen können kein Anbieterprofil anlegen", async () => {
    await expect(as(produzent, (tx) => saveOwnProfile(tx, { userId: produzent, companyId: prodCompany }, profile()))).rejects.toThrow(
      /Dienstleister/,
    );
  });

  it("fremde Profile lassen sich nicht bearbeiten", async () => {
    const res = await as(produzent, (tx) => tx.execute(sql`update providers set display_name = 'X' where id = ${ownId} returning id`));
    expect(rowsOf(res)).toHaveLength(0);
  });
});

describe("Prüfung durch die Plattform", () => {
  it("„verifiziert“ verlangt alle fünf Kriterien", async () => {
    await expect(
      as(admin, (tx) =>
        reviewProvider(tx, { userId: admin }, ownId, { basis: ["identity", "qualification"], status: "verified", active: true, isPartner: false }),
      ),
    ).rejects.toThrow(/3 von 5/);
  });

  it("die Datenbank erzwingt die fünf Kriterien auch ohne App", async () => {
    const e2 = await as(admin, (tx) => tx.execute(sql`update providers set verification_status = 'verified' where id = ${ownId}`)).catch((e) => e);
    expect(errText(e2)).toMatch(/verified_needs_all_criteria/);
  });

  it("Freigabe mit allen Kriterien macht das Profil sichtbar und dokumentiert Prüfer und Zeitpunkt", async () => {
    await as(admin, (tx) =>
      reviewProvider(tx, { userId: admin }, ownId, {
        basis: [...ALL],
        evidence: { identity: "HRB 12345, AG München", qualification: "Fachanwaltstitel", industry_relevance: "" },
        status: "verified",
        active: true,
        isPartner: true,
      }),
    );
    const p = await as(produzent, (tx) => getProvider(tx, ownId));
    expect(p).toMatchObject({ verificationStatus: "verified", active: true, isPartner: true, verifiedBy: admin });
    expect(p!.verifiedAt).not.toBeNull();
    expect(p!.verificationEvidence).toEqual({ identity: "HRB 12345, AG München", qualification: "Fachanwaltstitel" });
    const [row] = await t.db.query<{ t: string }>("select jsonb_typeof(verification_evidence) as t from providers where id = $1", [ownId]);
    expect(row!.t).toBe("object");
  });

  it("Selbstpflege nach der Freigabe aktualisiert den Stand, ändert aber nicht die Freigabe", async () => {
    await as(anbieterin, (tx) => saveOwnProfile(tx, { userId: anbieterin, companyId: providerCompany }, { ...profile(), description: "Neu" }));
    const after = (await as(produzent, (tx) => getProvider(tx, ownId)))!;
    expect(after.description).toBe("Neu");
    expect(after.verificationStatus).toBe("verified");
    expect(after.active).toBe(true);
  });
});

describe("Verzeichnis", () => {
  it("filtert nach Hauptkategorie inklusive Unterkategorien, nach Land (remote zählt) und Text", async () => {
    expect(await as(produzent, (tx) => listProviders(tx, { categoryKey: "media_law" }))).toHaveLength(1);
    expect(await as(produzent, (tx) => listProviders(tx, { categoryKey: "insurance" }))).toHaveLength(0);
    expect(await as(produzent, (tx) => listProviders(tx, { country: "ES" }))).toHaveLength(1);
    expect(await as(produzent, (tx) => listProviders(tx, { q: "kanzlei" }))).toHaveLength(1);
  });

  it("Katalog zählt sichtbare Anbieter je Bereich und kennt Film Commission", async () => {
    const cats = await as(produzent, (tx) => listCategories(tx));
    expect(cats.find((c) => c.key === "media_law")!.total).toBe(2);
    expect(cats.some((c) => c.key === "film_commission")).toBe(true);
  });
});

describe("Kuration und Import", () => {
  const csv = [
    "name;website;email;telefon;leistungen;laender;region;beschreibung;referenz",
    'Versicherung Nord;https://vn.example;info@vn.example;;film_insurance|eo_insurance;DE|AT;Hamburg;"Produktions-; Ausfall- und E&O-Versicherung";vn-1',
    "Kaputt ohne Leistung;;;;;DE;;;",
    "Unbekannte Leistung;;;;zaubern;DE;;;",
    "Film Commission Bayern;https://fc.example;;;film_commission;DE;Bayern;;fc-by",
  ].join("\n");

  it("CSV-Parser versteht Anführungszeichen mit Trennzeichen darin", () => {
    expect(parseCsv('a;b\n"x;y";"z ""q"""')[1]).toEqual(["x;y", 'z "q"']);
  });

  it("importiert gültige Zeilen als unsichtbare, kuratierte Profile und meldet Fehler je Zeile", async () => {
    const known = new Set(Object.keys(cat));
    const res = await as(admin, (tx) => importProviders(tx, { userId: admin }, new CsvProviderSource(csv, known)));
    expect(res.created).toBe(2);
    expect(res.issues.map((i) => i.line)).toEqual([3, 4]);
    const all = await as(admin, (tx) => listProviders(tx, { includeInactive: true }));
    expect(all.find((p) => p.displayName === "Versicherung Nord")).toMatchObject({
      active: false,
      verificationStatus: "unverified",
      sourceKind: "curated",
    });
    const again = await as(admin, (tx) => importProviders(tx, { userId: admin }, new CsvProviderSource(csv, known)));
    expect(again).toMatchObject({ created: 0, updated: 2 });
  });

  it("nur die Plattform darf kuratieren", async () => {
    await expect(as(produzent, (tx) => saveCuratedProvider(tx, { userId: produzent }, profile()))).rejects.toThrow();
  });

  it("Abdeckung der zehn Startbereiche", async () => {
    const cov = await as(admin, (tx) => startAreaCoverage(tx, START_AREAS));
    expect(cov).toHaveLength(10);
    expect(cov.find((c) => c.key === "media_law")).toMatchObject({ total: 1, visible: 1, verified: 1 });
    expect(cov.find((c) => c.key === "film_insurance")).toMatchObject({ total: 1, visible: 0 });
    expect(cov.find((c) => c.key === "film_commission")!.total).toBe(1);
  });
});
