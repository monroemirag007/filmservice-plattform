import { randomUUID } from "node:crypto";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { hash, verify } from "@node-rs/argon2";
import { eq, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { authSchema, users } from "@/infra/db/schema";
import type { Mailer } from "@/infra/mail/types";
import { hashForAudit } from "@/domain/shared/tokens";

// Argon2id-Parameter nach OWASP-Empfehlung (19 MiB, 2 Iterationen)
const ARGON2 = { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export type AuthDeps = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: PgDatabase<PgQueryResultHKT, any>;
  mailer: Mailer;
  baseURL?: string;
  secret?: string;
  secureCookies?: boolean;
};

/**
 * Auth-Konfiguration als Fabrik: In der App mit postgres-js + echtem Mailer (src/lib/auth.ts),
 * in Tests mit PGlite + Test-Mailer (tests/auth.test.ts). So prüfen die Tests exakt diese Konfiguration.
 */
export function createAuth({ db, mailer, baseURL, secret, secureCookies = false }: AuthDeps) {
  const auditSecret = secret ?? "";

  async function audit(
    action: string,
    actor: string | null,
    meta: Record<string, unknown> = {},
    ip?: string | null,
    ua?: string | null,
  ) {
    await db.execute(sql`select app.write_audit(${action}, null, 'user', ${actor}::uuid, ${JSON.stringify(meta)}::jsonb,
      ${actor}::uuid, ${hashForAudit(ip, auditSecret)}, ${hashForAudit(ua, auditSecret)})`);
  }

  /**
   * Fehlgeschlagene Anmeldungen protokollieren. Gespeichert werden nur die Benutzer-ID (falls das Konto existiert),
   * der Grund (HTTP-Status) und gehashte IP/User-Agent – nie die eingegebene E-Mail-Adresse oder das Passwort.
   */
  const auditFailedSignIn = createAuthMiddleware(async (ctx) => {
    const paths = ["/sign-in/email", "/two-factor/verify-totp", "/two-factor/verify-backup-code"];
    if (!paths.includes(ctx.path)) return;
    const returned = ctx.context.returned;
    if (!(returned instanceof APIError)) return;
    let userId: string | null = null;
    const email = typeof ctx.body?.email === "string" ? ctx.body.email.toLowerCase() : null;
    if (email) {
      const [found] = await db.select({ id: users.id }).from(users).where(sql`lower(${users.email}) = ${email}`);
      userId = found?.id ?? null;
    }
    await audit(
      ctx.path === "/sign-in/email" ? "auth.login_failed" : "auth.two_factor_failed",
      userId,
      { status: returned.statusCode, unknown_account: email !== null && userId === null },
      ctx.request?.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
      ctx.request?.headers.get("user-agent") ?? null,
    );
  });

  return betterAuth({
    appName: "Cinematic Sense",
    baseURL,
    secret,
    database: drizzleAdapter(db, { provider: "pg", schema: authSchema }),

    user: {
      modelName: "users",
      additionalFields: {
        locale: { type: "string", required: false, defaultValue: "de", input: true },
        isPlatformAdmin: { type: "boolean", required: false, defaultValue: false, input: false },
      },
    },
    session: {
      modelName: "sessions",
      expiresIn: 60 * 60 * 24 * 7, // 7 Tage
      updateAge: 60 * 60 * 24, // täglich verlängern, solange aktiv
    },
    account: { modelName: "accounts" },
    verification: { modelName: "verifications" },

    advanced: {
      database: { generateId: () => randomUUID() },
      useSecureCookies: secureCookies,
    },

    rateLimit: {
      enabled: true,
      storage: "database",
      modelName: "rateLimits",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60, max: 3 },
        "/request-password-reset": { window: 300, max: 3 },
        "/two-factor/verify-totp": { window: 60, max: 5 },
      },
    },

    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      revokeSessionsOnPasswordReset: true,
      password: {
        hash: (password) => hash(password, ARGON2),
        verify: ({ hash: stored, password }) => verify(stored, password),
      },
      sendResetPassword: async ({ user, url }) => {
        await mailer.send({
          to: user.email,
          subject: "Passwort zurücksetzen",
          text: `Hallo ${user.name},\n\nüber diesen Link kannst du dein Passwort zurücksetzen (1 Stunde gültig):\n${url}\n\nWenn du das nicht angefordert hast, ignoriere diese E-Mail.`,
        });
      },
    },

    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url }) => {
        await mailer.send({
          to: user.email,
          subject: "Bitte bestätige deine E-Mail-Adresse",
          text: `Hallo ${user.name},\n\nbitte bestätige deine E-Mail-Adresse:\n${url}`,
        });
      },
    },

    hooks: { after: auditFailedSignIn },

    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            await audit("auth.user_registered", user.id);
          },
        },
      },
      session: {
        create: {
          after: async (session) => {
            await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, session.userId));
            await audit("auth.login", session.userId, {}, session.ipAddress, session.userAgent);
          },
        },
      },
    },

    plugins: [
      twoFactor({
        issuer: "Cinematic Sense",
        schema: { twoFactor: { modelName: "twoFactors" } },
      }),
      nextCookies(), // muss das letzte Plugin sein
    ],
  });
}
