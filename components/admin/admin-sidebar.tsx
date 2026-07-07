"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { hasPermission, PERMISSION } from "@/lib/auth/permissions";
import type { UserRole } from "@/constants/roles";
import { LogoutButton } from "./logout-button";

interface NavItem {
  href: string;
  label: string;
  /** `undefined` means "visible to any authenticated admin" — matches what the backing API
   *  route actually requires, so the nav never promises a screen the API would then reject. */
  permission?: (typeof PERMISSION)[keyof typeof PERMISSION];
}

const NAV_ITEMS: NavItem[] = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/events", label: "Events" },
  { href: "/admin/registrations", label: "Registrations", permission: PERMISSION.VIEW_REGISTRATIONS },
  { href: "/admin/analytics", label: "Analytics", permission: PERMISSION.VIEW_ANALYTICS },
  { href: "/admin/speakers", label: "Speakers" },
  { href: "/admin/venues", label: "Venues" },
  { href: "/admin/campaigns", label: "Campaigns & UTM" },
  { href: "/admin/settings", label: "Settings", permission: PERMISSION.MANAGE_SETTINGS },
];

export function AdminSidebar({ adminName, role }: { adminName: string; role: UserRole }) {
  const pathname = usePathname();

  const visibleItems = NAV_ITEMS.filter((item) => !item.permission || hasPermission(role, item.permission));

  return (
    <aside className="w-60 shrink-0 border-r border-slate-200 bg-white flex flex-col">
      <div className="p-5 border-b border-slate-200">
        <p className="font-semibold text-slate-900">Viir Trading</p>
        <p className="text-xs text-slate-500">Events Admin</p>
      </div>
      <nav className="flex-1 p-3 space-y-1">
        {visibleItems.map((item) => {
          const isActive = item.href === "/admin" ? pathname === "/admin" : pathname?.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "block rounded-md px-3 py-2 text-sm font-medium transition-colors",
                isActive ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="p-3 border-t border-slate-200 space-y-2">
        <div className="px-3">
          <p className="text-sm font-medium text-slate-900 truncate">{adminName}</p>
          <p className="text-xs text-slate-500 capitalize">{role.replace(/_/g, " ")}</p>
        </div>
        <LogoutButton />
      </div>
    </aside>
  );
}
