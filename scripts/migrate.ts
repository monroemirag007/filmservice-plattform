import postgres from "postgres";
import { fromPostgresJs } from "../src/infra/db/executor";
import { migrate } from "../src/infra/db/migrator";

const url = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
if (!url) {
  console.error("MIGRATION_DATABASE_URL (oder DATABASE_URL) fehlt.");
  process.exit(1);
}

const sql = postgres(url, {
  max: 1,
  ssl: process.env.DATABASE_SSL === "true" ? "require" : false,
  onnotice: () => {},
});

try {
  const applied = await migrate(fromPostgresJs(sql), { log: console.log });
  console.log(applied.length ? `${applied.length} Migration(en) angewendet.` : "Datenbank ist aktuell.");
} catch (err) {
  console.error(err);
  process.exitCode = 1;
} finally {
  await sql.end();
}
