/**
 * Dais portal roles. Committee Directors (CD) and Assistant Committee
 * Directors (ACD) run one committee each from /dais. They are kept apart from
 * `AdminRole` on purpose, so every `requireAdminSession()` stays closed to them.
 * See `context/doc/specs-daisportal.md`.
 */

import type { AdminRole } from "@/lib/admin/types";

export type DaisRole = "cd" | "acd";

export const DAIS_ROLES: DaisRole[] = ["cd", "acd"];

export const DAIS_ROLE_LABELS: Record<DaisRole, string> = {
  cd: "Committee Director",
  acd: "Assistant Committee Director",
};

/** Secretariat roles that may open the dais portal to look, not to run it. */
export const DAIS_VIEWER_ROLES: AdminRole[] = ["admin", "eb"];

export type DaisPortalRole = DaisRole | "admin" | "eb";

export function isDaisRole(value: unknown): value is DaisRole {
  return DAIS_ROLES.includes(value as DaisRole);
}

export function isDaisPortalRole(value: unknown): value is DaisPortalRole {
  return isDaisRole(value) || DAIS_VIEWER_ROLES.includes(value as AdminRole);
}

/** A secretariat role like "Assistant Director" defaults to ACD; anything else to CD. */
export function positionFromRole(role: string): DaisRole {
  return /assistant|\bacd\b/i.test(role) ? "acd" : "cd";
}
