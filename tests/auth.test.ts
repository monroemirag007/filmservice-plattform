/**
 * Prüft die echte Auth-Konfiguration (src/lib/auth-config.ts) gegen die migrierte Datenbank:
 * Tabellen-/Feldzuordnung, E-Mail-Bestätigung, Argon2id, Audit-Einträge, 2FA-Einrichtung.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuth } from "../src/lib/auth-config";
import type { Mail } from "../src/infra/mail/types";
import { createTestDb, type TestDb } from "./helpers/db";

let t: TestDb;
let auth: ReturnType<typeof createAuth>;
const outbox: Mail[] = [];
const PASSWORD = "sehr-sicheres-passwort-42";

beforeAll(async () => {
  t = await createTestDb();
  auth = createAuth({
    db: t.orm,
    mailer: { send: async (m) => void outbox.push(m) },
    baseURL: "http://localhost:3000",
    secret: "test-secret-test-secret-test-secret-00",
  });
});
afterAll(() => t.close());

const audits = async (action: string) =>
  t.db.query<{ actor_user_id: string | null; metadata: Record<string, unknown>; ip_hash: string | null }>(
    "select actor_user_id, metadata, ip_hash from audit_log where action = $1 order by id",
    [action],
  );

function tokenFrom(mail: Mail | undefined): string {
  const match = mail?.text.match(/token=([^&\s]+)/);
  if (!match) throw new Error("Kein Token in der E-Mail");
  return match[1]!;
}

function cookieHeader(headers: Headers): Headers {
  const cookies = headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  return new Headers({ cookie: cookies });
}

describe("Registrierung & Login", () => {
  let userId: string;

  it("legt Benutzer in users an und verschickt eine Bestätigungs-E-Mail", async () => {
    const res = await auth.api.signUpEmail({
      body: { name: "Ada Regie", email: "Ada@Example.com", password: PASSWORD },
    });
    userId = res.user.id;
    expect(userId).toMatch(/^[0-9a-f-]{36}$/);
    const [row] = await t.db.query<{ email: string; email_verified: boolean; is_platform_admin: boolean }>(
      "select email, email_verified, is_platform_admin from users where id = $1",
      [userId],
    );
    expect(row).toEqual({ email: "ada@example.com", email_verified: false, is_platform_admin: false });
    expect(outbox.at(-1)?.to).toBe("ada@example.com");
    expect((await audits("auth.user_registered")).map((a) => a.actor_user_id)).toEqual([userId]);
  });

  it("speichert das Passwort als Argon2id-Hash", async () => {
    const [acc] = await t.db.query<{ password: string; provider_id: string }>(
      "select password, provider_id from accounts where user_id = $1",
      [userId],
    );
    expect(acc!.provider_id).toBe("credential");
    expect(acc!.password).toMatch(/^\$argon2id\$/);
  });

  it("verweigert den Login vor der E-Mail-Bestätigung und protokolliert ihn", async () => {
    await expect(auth.api.signInEmail({ body: { email: "ada@example.com", password: PASSWORD } })).rejects.toMatchObject({
      statusCode: 403,
    });
    const failed = await audits("auth.login_failed");
    expect(failed.at(-1)).toMatchObject({ actor_user_id: userId, metadata: { status: 403, unknown_account: false } });
  });

  it("bestätigt die E-Mail über den Link-Token", async () => {
    const verifyMail = outbox.filter((m) => m.subject.includes("bestätige")).at(-1);
    await auth.api.verifyEmail({ query: { token: tokenFrom(verifyMail) } });
    const [row] = await t.db.query<{ email_verified: boolean }>("select email_verified from users where id = $1", [userId]);
    expect(row!.email_verified).toBe(true);
  });

  it("meldet an, legt eine Sitzung an und protokolliert den Login", async () => {
    const res = await auth.api.signInEmail({
      body: { email: "ada@example.com", password: PASSWORD },
      headers: new Headers({ "user-agent": "vitest", "x-forwarded-for": "203.0.113.7" }),
    });
    expect(res.user.id).toBe(userId);
    const sessions = await t.db.query("select 1 from sessions where user_id = $1", [userId]);
    expect(sessions.length).toBeGreaterThan(0);
    const [u] = await t.db.query<{ last_login_at: Date | null }>("select last_login_at from users where id = $1", [userId]);
    expect(u!.last_login_at).not.toBeNull();
    const logins = await audits("auth.login");
    expect(logins.at(-1)?.actor_user_id).toBe(userId);
  });

  it("protokolliert falsche Passwörter ohne E-Mail-Adresse oder Passwort", async () => {
    await expect(
      auth.api.signInEmail({ body: { email: "ada@example.com", password: "falsches-passwort-123" } }),
    ).rejects.toMatchObject({ statusCode: 401 });
    const last = (await audits("auth.login_failed")).at(-1)!;
    expect(last).toMatchObject({ actor_user_id: userId, metadata: { status: 401 } });
    expect(JSON.stringify(last)).not.toContain("ada@example.com");
    expect(JSON.stringify(last)).not.toContain("falsches");
  });

  it("protokolliert Login-Versuche für unbekannte Konten ohne Akteur", async () => {
    await expect(
      auth.api.signInEmail({ body: { email: "niemand@example.com", password: PASSWORD } }),
    ).rejects.toMatchObject({ statusCode: 401 });
    const last = (await audits("auth.login_failed")).at(-1)!;
    expect(last).toMatchObject({ actor_user_id: null, metadata: { unknown_account: true } });
  });

  it("Plattform-Admin-Recht lässt sich bei der Registrierung nicht setzen", async () => {
    const attempt = auth.api.signUpEmail({
      body: { name: "Mallory", email: "mallory@example.com", password: PASSWORD, isPlatformAdmin: true } as never,
    });
    await attempt.catch(() => undefined);
    const rows = await t.db.query<{ is_platform_admin: boolean }>(
      "select is_platform_admin from users where email = 'mallory@example.com'",
    );
    for (const r of rows) expect(r.is_platform_admin).toBe(false);
  });

  it("lehnt zu kurze Passwörter ab", async () => {
    await expect(
      auth.api.signUpEmail({ body: { name: "Kurz", email: "kurz@example.com", password: "kurz123" } }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe("Zwei-Faktor-Anmeldung", () => {
  it("speichert das TOTP-Geheimnis in two_factors, aktiv erst nach Bestätigung", async () => {
    const { headers } = await auth.api.signInEmail({
      body: { email: "ada@example.com", password: PASSWORD },
      returnHeaders: true,
    });
    const res = await auth.api.enableTwoFactor({ body: { password: PASSWORD }, headers: cookieHeader(headers) });
    expect("totpURI" in res && res.totpURI).toMatch(/^otpauth:\/\/totp\//);
    const rows = await t.db.query<{ secret: string }>(
      "select tf.secret from two_factors tf join users u on u.id = tf.user_id where u.email = 'ada@example.com'",
    );
    expect(rows).toHaveLength(1);
    const [u] = await t.db.query<{ two_factor_enabled: boolean }>(
      "select two_factor_enabled from users where email = 'ada@example.com'",
    );
    expect(u!.two_factor_enabled).toBe(false);
  });
});
