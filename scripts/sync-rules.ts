import postgres from "postgres";
import { fromPostgresJs } from "../src/infra/db/executor";
import { loadRuleFile, syncRules } from "../src/domain/needs/sync";

const url = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
if (!url) {
  console.error("MIGRATION_DATABASE_URL fehlt.");
  process.exit(1);
}
const sql = postgres(url, { max: 1, ssl: process.env.DATABASE_SSL === "true" ? "require" : false, onnotice: () => {} });
try {
  const r = await syncRules(fromPostgresJs(sql), await loadRuleFile());
  console.log(`Regelwerk: ${r.created.length} neu, ${r.updated.length} geändert, ${r.deactivated.length} deaktiviert, ${r.unchanged} unverändert.`);
  for (const k of r.updated) console.log(`  ~ ${k}`);
  for (const k of r.deactivated) console.log(`  - ${k}`);
} catch (err) {
  console.error(err);
  process.exitCode = 1;
} finally {
  await sql.end();
}
