/**
 * Admin role constants and privilege ordering.
 * Mirrors DATABASE_SCHEMA.md `AdminUser.role` and PRD.md §4 personas.
 */

export const USER_ROLES = {
  SUPER_ADMIN: "super_admin",
  EVENT_MANAGER: "event_manager",
  MARKETING_ANALYST: "marketing_analyst",
  VIEWER: "viewer",
} as const;

export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];

export const USER_ROLE_VALUES = Object.values(USER_ROLES);

/**
 * Ordered lowest-to-highest privilege. Used by authorization checks (added in Milestone 1 —
 * Critical Security, see ROADMAP.md) to answer "does this role meet or exceed the required role."
 */
export const ROLE_HIERARCHY: UserRole[] = [
  USER_ROLES.VIEWER,
  USER_ROLES.MARKETING_ANALYST,
  USER_ROLES.EVENT_MANAGER,
  USER_ROLES.SUPER_ADMIN,
];

export function roleMeetsMinimum(role: UserRole, minimumRole: UserRole): boolean {
  return ROLE_HIERARCHY.indexOf(role) >= ROLE_HIERARCHY.indexOf(minimumRole);
}
