import { createHash, randomBytes } from "node:crypto";

/** Zufälliges, URL-taugliches Token (256 Bit). Der Klartext wird nur einmal versendet. */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

/** In der Datenbank liegt ausschließlich der Hash. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Pseudonymisierung von IP-Adresse / User-Agent für das Audit-Log. */
export function hashForAudit(value: string | null | undefined, secret: string): string | null {
  if (!value) return null;
  return createHash("sha256").update(`${secret}:${value}`).digest("hex").slice(0, 32);
}
