import { USER_ROLES, type UserRole } from "@/constants/roles";

/**
 * Named-permission layer on top of the role hierarchy already established in
 * constants/roles.ts (`ROLE_HIERARCHY`/`roleMeetsMinimum`). The hierarchy answers "does this
 * role meet or exceed X" — useful for the common case (`requireAuth(request,
 * USER_ROLES.EVENT_MANAGER)`, already used by the Event routes). This module answers "can this
 * role do this specific thing," which reads better at call sites for actions that don't map
 * cleanly onto a single minimum-rank cutoff (e.g. `marketing_analyst` and `event_manager` are
 * siblings in some respects, not strictly ordered for every capability).
 */
export const PERMISSION = {
  MANAGE_EVENTS: "MANAGE_EVENTS",
  MANAGE_ADMINS: "MANAGE_ADMINS",
  MANAGE_SETTINGS: "MANAGE_SETTINGS",
  VIEW_ANALYTICS: "VIEW_ANALYTICS",
  VIEW_REGISTRATIONS: "VIEW_REGISTRATIONS",
} as const;

export type Permission = (typeof PERMISSION)[keyof typeof PERMISSION];

const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  [USER_ROLES.SUPER_ADMIN]: [
    PERMISSION.MANAGE_EVENTS,
    PERMISSION.MANAGE_ADMINS,
    PERMISSION.MANAGE_SETTINGS,
    PERMISSION.VIEW_ANALYTICS,
    PERMISSION.VIEW_REGISTRATIONS,
  ],
  [USER_ROLES.EVENT_MANAGER]: [
    PERMISSION.MANAGE_EVENTS,
    PERMISSION.VIEW_REGISTRATIONS,
    PERMISSION.VIEW_ANALYTICS,
  ],
  [USER_ROLES.MARKETING_ANALYST]: [PERMISSION.VIEW_ANALYTICS, PERMISSION.VIEW_REGISTRATIONS],
  [USER_ROLES.VIEWER]: [PERMISSION.VIEW_ANALYTICS],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function permissionsForRole(role: UserRole): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}
