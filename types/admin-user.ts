import type { ID, Timestamps } from "./common";
import type { UserRole } from "@/constants/roles";

export type AdminUserAccountStatus = "active" | "disabled";

/**
 * Public/shared shape of an admin user.
 *
 * Deliberately does NOT include `passwordHash`. That field is a server-only, storage-layer
 * concern (see DATABASE_SCHEMA.md `AdminUser`) and must never travel through this shared type,
 * which is the one that API responses and client code will use — directly enforcing PRD.md
 * §13's "no secret in the client bundle" requirement at the type level.
 */
export interface AdminUser extends Timestamps {
  id: ID;
  name: string;
  email: string;
  role: UserRole;
  status: AdminUserAccountStatus;
  lastLoginAt: string | null;
}
