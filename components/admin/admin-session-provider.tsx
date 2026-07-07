"use client";

import { createContext, useContext } from "react";
import type { UserRole } from "@/constants/roles";
import { hasPermission, type Permission } from "@/lib/auth/permissions";

export interface AdminSessionInfo {
  adminId: string;
  name: string;
  email: string;
  role: UserRole;
}

const AdminSessionContext = createContext<AdminSessionInfo | null>(null);

/** Set once, server-side, by the already-validated session in
 *  `app/admin/(dashboard)/layout.tsx` — every client component under the dashboard can read
 *  the current admin's role from here instead of re-fetching `/api/admin/me` on every screen. */
export function AdminSessionProvider({
  value,
  children,
}: {
  value: AdminSessionInfo;
  children: React.ReactNode;
}) {
  return <AdminSessionContext.Provider value={value}>{children}</AdminSessionContext.Provider>;
}

export function useAdminSession(): AdminSessionInfo {
  const context = useContext(AdminSessionContext);
  if (!context) {
    throw new Error("useAdminSession must be used within AdminSessionProvider");
  }
  return context;
}

/** Convenience wrapper — the pattern every CRUD screen uses to decide whether to show
 *  create/edit/delete actions (`hasPermission`), never relying on this alone for the API
 *  itself, which enforces the same check server-side. */
export function useHasPermission(permission: Permission): boolean {
  const { role } = useAdminSession();
  return hasPermission(role, permission);
}
