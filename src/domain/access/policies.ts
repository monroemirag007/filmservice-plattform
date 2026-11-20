/**
 * Zentrale, reine Autorisierungsregeln der Anwendungsebene.
 * Die Datenbank erzwingt die Mandantentrennung zusätzlich per RLS (db/migrations/0002_access_control.sql);
 * diese Funktionen steuern UI und feinere Regeln, die RLS nicht abbildet (z. B. wer welche Rolle vergeben darf).
 */
export type CompanyRole = "owner" | "admin" | "member";
export type ProjectRole = "lead" | "editor" | "viewer";

export const companyRoleLabel: Record<CompanyRole, string> = {
  owner: "Inhaber",
  admin: "Administrator",
  member: "Mitglied",
};

export function canManageMembers(role: CompanyRole | null | undefined): boolean {
  return role === "owner" || role === "admin";
}

/** Nur Inhaber dürfen weitere Administratoren einladen; Administratoren laden Mitglieder ein. */
export function canInviteWithRole(inviter: CompanyRole | null | undefined, invitedRole: "admin" | "member"): boolean {
  if (inviter === "owner") return true;
  if (inviter === "admin") return invitedRole === "member";
  return false;
}

/** Inhaber können nicht entfernt oder herabgestuft werden (Übertragung ist ein eigener Prozess). */
export function canChangeMember(
  actor: CompanyRole | null | undefined,
  target: CompanyRole,
  newRole?: CompanyRole,
): boolean {
  if (target === "owner" || newRole === "owner") return false;
  if (actor === "owner") return true;
  if (actor === "admin") return target === "member" && (newRole === undefined || newRole === "member");
  return false;
}

/** 2FA ist für Inhaber und Plattform-Admins Pflicht (Sicherheitskonzept 5.3). */
export function requiresTwoFactor(opts: { isPlatformAdmin: boolean; companyRoles: CompanyRole[] }): boolean {
  return opts.isPlatformAdmin || opts.companyRoles.includes("owner");
}
