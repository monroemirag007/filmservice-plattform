import "server-only";
import { db } from "@/infra/db/client";
import { mailer } from "@/infra/mail/mailer";
import { createAuth } from "./auth-config";

export const auth = createAuth({
  db,
  mailer,
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  secureCookies: process.env.NODE_ENV === "production",
});

export type Session = typeof auth.$Infer.Session;
