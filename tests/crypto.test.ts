import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptField, encryptField, keyringFrom, needsReencryption } from "../src/infra/crypto/fields";

const k1 = randomBytes(32).toString("base64");
const k2 = randomBytes(32).toString("base64");
const ring = keyringFrom(k1);

describe("Feldverschlüsselung", () => {
  it("verschlüsselt und entschlüsselt", () => {
    const enc = encryptField("80000000", "budget:p1", ring);
    expect(enc).toMatch(/^v1:/);
    expect(enc).not.toContain("80000000");
    expect(decryptField(enc, "budget:p1", ring)).toBe("80000000");
  });

  it("erzeugt bei gleichem Inhalt unterschiedliche Chiffrate", () => {
    expect(encryptField("x", "c", ring)).not.toBe(encryptField("x", "c", ring));
  });

  it("lehnt ein in eine andere Zeile kopiertes Chiffrat ab", () => {
    const enc = encryptField("80000000", "budget:p1", ring);
    expect(() => decryptField(enc, "budget:p2", ring)).toThrow();
  });

  it("erkennt Manipulation", () => {
    const enc = encryptField("80000000", "budget:p1", ring);
    const parts = enc.split(":");
    parts[4] = Buffer.from("90000000").toString("base64url");
    expect(() => decryptField(parts.join(":"), "budget:p1", ring)).toThrow();
  });

  it("entschlüsselt nach Schlüsselrotation alte Werte und markiert sie zur Neuverschlüsselung", () => {
    const old = encryptField("geheim", "c", ring);
    const rotated = keyringFrom(k2, [k1]);
    expect(decryptField(old, "c", rotated)).toBe("geheim");
    expect(needsReencryption(old, rotated)).toBe(true);
    expect(needsReencryption(encryptField("geheim", "c", rotated), rotated)).toBe(false);
  });

  it("verlangt einen 32-Byte-Schlüssel", () => {
    expect(() => keyringFrom(randomBytes(16).toString("base64"))).toThrow(/32 Byte/);
  });
});
