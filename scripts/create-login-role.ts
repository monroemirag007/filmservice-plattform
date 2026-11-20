/**
 * Legt die Login-Rolle der Anwendung an (bzw. setzt ihr Passwort neu).
 * Die Rolle besitzt keine Tabellen und erbt nur die Rechte von app_rw → RLS greift immer.
 *
 *   APP_LOGIN_PASSWORD=... npm run db:create-login-role
 *
 * Gleich auf lokalem Postgres, Supabase und eigenem Server.
 */
import postgres from "postgres";

const url = process.env.MIGRATION_DATABASE_URL;
const role = process.env.APP_LOGIN_ROLE ?? "app_login";
const password = process.env.APP_LOGIN_PASSWORD;

if (!url || !password) {
  console.error("MIGRATION_DATABASE_URL und APP_LOGIN_PASSWORD müssen gesetzt sein.");
  process.exit(1);
}
if (!/^[a-z_][a-z0-9_]*$/.test(role)) {
  console.error("Ungültiger Rollenname.");
  process.exit(1);
}

const sql = postgres(url, { max: 1, ssl: process.env.DATABASE_SSL === "true" ? "require" : false });
try {
  const [exists] = await sql`select 1 from pg_roles where rolname = ${role}`;
  // Passwort als Literal escapen (Rollen-DDL unterstützt keine Bind-Parameter)
  const pw = `'${password.replace(/'/g, "''")}'`;
  if (exists) {
    await sql.unsafe(`alter role ${role} with login password ${pw}`);
  } else {
    await sql.unsafe(`create role ${role} with login inherit password ${pw}`);
  }
  await sql.unsafe(`grant app_rw to ${role}`);
  await sql.unsafe(`alter role ${role} set statement_timeout = '15s'`);
  console.log(`Rolle ${role} ist bereit (Mitglied von app_rw).`);
} finally {
  await sql.end();
}
