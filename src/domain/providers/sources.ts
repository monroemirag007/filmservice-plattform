/**
 * Austauschbare Schnittstelle für externe Anbieterdaten (Konzept 1.7).
 * Jede Quelle ist in data_sources dokumentiert (Herkunft, Nutzungsrechte, Schnittstellenart).
 * Fällt eine Quelle aus, arbeitet die Plattform mit dem zuletzt gültigen Stand weiter.
 * Kein Scraping: nur Selbstpflege, kuratierte Erfassung, vertraglich vereinbarte Feeds.
 */
export type ExternalProviderRecord = {
  sourceReference: string;
  displayName: string;
  description: string | null;
  website: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  categoryKeys: string[];
  countries: string[];
  region: string | null;
};

export type RecordIssue = { line: number; message: string };

export interface ExternalProviderSource {
  /** Schlüssel des data_sources-Eintrags (kind) */
  readonly kind: "curated" | "partner_api" | "public_register";
  fetchRecords(): Promise<{ records: ExternalProviderRecord[]; issues: RecordIssue[] }>;
  healthCheck(): Promise<"ok" | "degraded" | "down">;
}

// ------------------------------------------------------------------ CSV (kuratierte Erfassung)

export const CSV_COLUMNS = ["name", "website", "email", "telefon", "leistungen", "laender", "region", "beschreibung", "referenz"] as const;

/** Minimaler RFC-4180-Parser; erkennt Semikolon (Excel DE) oder Komma als Trenner. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  const firstLine = src.split("\n", 1)[0] ?? "";
  const sep = (firstLine.match(/;/g)?.length ?? 0) >= (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

const urlOk = (v: string) => /^https?:\/\/[^\s]+\.[^\s]+$/i.test(v);
const mailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

export class CsvProviderSource implements ExternalProviderSource {
  readonly kind = "curated" as const;
  constructor(private text: string, private knownCategories: Set<string>) {}

  async healthCheck() {
    return "ok" as const;
  }

  async fetchRecords() {
    const rows = parseCsv(this.text);
    const issues: RecordIssue[] = [];
    const records: ExternalProviderRecord[] = [];
    if (!rows.length) return { records, issues: [{ line: 1, message: "Die Datei ist leer." }] };
    const header = rows[0]!.map((h) => h.trim().toLowerCase().replace("ä", "ae"));
    const idx = Object.fromEntries(CSV_COLUMNS.map((c) => [c, header.indexOf(c)]));
    if (idx.name! < 0 || idx.leistungen! < 0 || idx.laender! < 0) {
      return { records, issues: [{ line: 1, message: "Kopfzeile braucht mindestens: name; leistungen; laender" }] };
    }
    const get = (r: string[], c: (typeof CSV_COLUMNS)[number]) => (idx[c]! >= 0 ? (r[idx[c]!] ?? "").trim() : "");
    rows.slice(1).forEach((r, i) => {
      const line = i + 2;
      const name = get(r, "name");
      if (!name) return issues.push({ line, message: "Name fehlt" });
      const categoryKeys = get(r, "leistungen").split(/[|,]/).map((s) => s.trim()).filter(Boolean);
      const unknown = categoryKeys.filter((k) => !this.knownCategories.has(k));
      if (!categoryKeys.length) return issues.push({ line, message: `${name}: keine Leistung angegeben` });
      if (unknown.length) return issues.push({ line, message: `${name}: unbekannte Leistung ${unknown.join(", ")}` });
      const countries = get(r, "laender").split(/[|,]/).map((s) => s.trim().toUpperCase()).filter(Boolean);
      if (!countries.length || countries.some((c) => !/^[A-Z]{2}$/.test(c))) {
        return issues.push({ line, message: `${name}: Länder als ISO-Codes angeben, z. B. DE|AT` });
      }
      const website = get(r, "website");
      const email = get(r, "email");
      if (website && !urlOk(website)) return issues.push({ line, message: `${name}: Website muss mit https:// beginnen` });
      if (email && !mailOk(email)) return issues.push({ line, message: `${name}: E-Mail-Adresse ungültig` });
      records.push({
        sourceReference: get(r, "referenz") || name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        displayName: name,
        description: get(r, "beschreibung") || null,
        website: website || null,
        contactEmail: email || null,
        contactPhone: get(r, "telefon") || null,
        categoryKeys,
        countries,
        region: get(r, "region") || null,
      });
    });
    return { records, issues };
  }
}
