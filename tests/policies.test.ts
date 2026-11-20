import { describe, expect, it } from "vitest";
import { canChangeMember, canInviteWithRole, requiresTwoFactor } from "../src/domain/access/policies";
import { hashToken } from "../src/domain/shared/tokens";

describe("Rollenregeln", () => {
  it("nur Inhaber laden Administratoren ein", () => {
    expect(canInviteWithRole("owner", "admin")).toBe(true);
    expect(canInviteWithRole("admin", "admin")).toBe(false);
    expect(canInviteWithRole("admin", "member")).toBe(true);
    expect(canInviteWithRole("member", "member")).toBe(false);
    expect(canInviteWithRole(null, "member")).toBe(false);
  });

  it("Inhaber können weder entfernt noch herabgestuft werden", () => {
    expect(canChangeMember("owner", "owner")).toBe(false);
    expect(canChangeMember("owner", "admin", "owner")).toBe(false);
    expect(canChangeMember("owner", "admin", "member")).toBe(true);
    expect(canChangeMember("admin", "admin")).toBe(false);
    expect(canChangeMember("admin", "member")).toBe(true);
    expect(canChangeMember("admin", "member", "admin")).toBe(false);
    expect(canChangeMember("member", "member")).toBe(false);
  });

  it("2FA ist für Inhaber und Plattform-Admins Pflicht", () => {
    expect(requiresTwoFactor({ isPlatformAdmin: false, companyRoles: ["owner"] })).toBe(true);
    expect(requiresTwoFactor({ isPlatformAdmin: true, companyRoles: [] })).toBe(true);
    expect(requiresTwoFactor({ isPlatformAdmin: false, companyRoles: ["admin", "member"] })).toBe(false);
  });

  it("Tokens werden nur gehasht gespeichert", () => {
    expect(hashToken("abc")).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken("abc")).not.toContain("abc");
  });
});
