import { describe, it, expect } from "vitest";
import { hasPermission, PERMISSION } from "./permissions";
import { USER_ROLES } from "@/constants/roles";

describe("hasPermission", () => {
  it("grants super_admin every permission", () => {
    for (const permission of Object.values(PERMISSION)) {
      expect(hasPermission(USER_ROLES.SUPER_ADMIN, permission)).toBe(true);
    }
  });

  it("grants event_manager MANAGE_EVENTS but not MANAGE_ADMINS", () => {
    expect(hasPermission(USER_ROLES.EVENT_MANAGER, PERMISSION.MANAGE_EVENTS)).toBe(true);
    expect(hasPermission(USER_ROLES.EVENT_MANAGER, PERMISSION.MANAGE_ADMINS)).toBe(false);
  });

  it("grants marketing_analyst analytics/registrations but not event management", () => {
    expect(hasPermission(USER_ROLES.MARKETING_ANALYST, PERMISSION.VIEW_ANALYTICS)).toBe(true);
    expect(hasPermission(USER_ROLES.MARKETING_ANALYST, PERMISSION.VIEW_REGISTRATIONS)).toBe(true);
    expect(hasPermission(USER_ROLES.MARKETING_ANALYST, PERMISSION.MANAGE_EVENTS)).toBe(false);
  });

  it("grants viewer only VIEW_ANALYTICS", () => {
    expect(hasPermission(USER_ROLES.VIEWER, PERMISSION.VIEW_ANALYTICS)).toBe(true);
    expect(hasPermission(USER_ROLES.VIEWER, PERMISSION.VIEW_REGISTRATIONS)).toBe(false);
    expect(hasPermission(USER_ROLES.VIEWER, PERMISSION.MANAGE_EVENTS)).toBe(false);
    expect(hasPermission(USER_ROLES.VIEWER, PERMISSION.MANAGE_ADMINS)).toBe(false);
    expect(hasPermission(USER_ROLES.VIEWER, PERMISSION.MANAGE_SETTINGS)).toBe(false);
  });

  it("restricts MANAGE_SETTINGS and MANAGE_ADMINS to super_admin only", () => {
    for (const role of [USER_ROLES.EVENT_MANAGER, USER_ROLES.MARKETING_ANALYST, USER_ROLES.VIEWER]) {
      expect(hasPermission(role, PERMISSION.MANAGE_SETTINGS)).toBe(false);
      expect(hasPermission(role, PERMISSION.MANAGE_ADMINS)).toBe(false);
    }
  });
});
