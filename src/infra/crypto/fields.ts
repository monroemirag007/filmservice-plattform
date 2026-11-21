import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Anwendungsseitige Verschlüsselung einzelner sensibler Felder (Entscheidung E6: nur Finanzfelder).
 *
 * Format:  v1:<keyId>:<iv>:<tag>:<ciphertext>   (alles base64url)
 * - AES-256-GCM, 96-Bit-IV pro Wert
 * - "Kontext" (z. B. "project_financials.budget_total:<projectId>") geht als AAD ein:
 *   ein Chiffrat lässt sich nicht unbemerkt in eine andere Zeile oder ein anderes Feld kopieren.
 * - Schlüsselrotation: neuer Schlüssel in APP_ENCRYPTION_KEY, alte in APP_ENCRYPTION_KEYS_OLD
 *   (kommagetrennt). Entschlüsselt wird mit dem Schlüssel, dessen keyId im Wert steht.
 * Schlüssel liegen nie in der Datenbank.
 */
export type Keyring = { current: Buffer; all: Map<string, Buffer> };

const keyId = (key: Buffer) => createHash("sha256").update(key).digest("base64url").slice(0, 8);

function parseKey(b64: string): Buffer {
  const key = Buffer.from(b64.trim(), "base64");
  if (key.length !== 32) throw new Error("Verschlüsselungsschlüssel muss 32 Byte (base64) lang sein");
  return key;
}

export function keyringFrom(current: string, old: string[] = []): Keyring {
  const cur = parseKey(current);
  const all = new Map<string, Buffer>([[keyId(cur), cur]]);
  for (const o of old.filter(Boolean)) {
    const k = parseKey(o);
    all.set(keyId(k), k);
  }
  return { current: cur, all };
}

let envKeyring: Keyring | null = null;
export function keyringFromEnv(): Keyring {
  if (!envKeyring) {
    const current = process.env.APP_ENCRYPTION_KEY;
    if (!current) throw new Error("APP_ENCRYPTION_KEY ist nicht gesetzt");
    envKeyring = keyringFrom(current, (process.env.APP_ENCRYPTION_KEYS_OLD ?? "").split(","));
  }
  return envKeyring;
}

export function encryptField(plaintext: string, context: string, keyring: Keyring = keyringFromEnv()): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyring.current, iv);
  cipher.setAAD(Buffer.from(context, "utf8"));
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const b = (x: Buffer) => x.toString("base64url");
  return ["v1", keyId(keyring.current), b(iv), b(cipher.getAuthTag()), b(ct)].join(":");
}

export function decryptField(value: string, context: string, keyring: Keyring = keyringFromEnv()): string {
  const [version, kid, iv, tag, ct] = value.split(":");
  if (version !== "v1" || !kid || !iv || !tag || ct === undefined) throw new Error("Unbekanntes Chiffrat-Format");
  const key = keyring.all.get(kid);
  if (!key) throw new Error("Schlüssel für dieses Feld fehlt (Rotation?)");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
  decipher.setAAD(Buffer.from(context, "utf8"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ct, "base64url")), decipher.final()]).toString("utf8");
}

/** Muss neu verschlüsselt werden (anderer Schlüssel als der aktuelle)? */
export function needsReencryption(value: string, keyring: Keyring = keyringFromEnv()): boolean {
  return value.split(":")[1] !== keyId(keyring.current);
}
