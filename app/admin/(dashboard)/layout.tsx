import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAuthService } from "@/lib/services";
import { SESSION_CONFIG } from "@/constants/auth";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { AdminSessionProvider } from "@/components/admin/admin-session-provider";

/**
 * Server-side route protection for every `/admin/*` screen except `/admin/login`: reads the
 * session cookie directly (via `next/headers`, not a fetch to our own API — this runs on the
 * server that owns the request) and redirects before any protected content renders, avoiding
 * the flash-of-content a client-only redirect would have. Uses the same `AuthService.
 * validateSession` every API route's `requireAuth` calls — not a second, parallel auth check.
 */
export default async function AdminDashboardLayout({ children }: { children: React.ReactNode }) {
  const token = cookies().get(SESSION_CONFIG.COOKIE_NAME)?.value;
  const validated = token ? await getAuthService().validateSession(token) : null;

  if (!validated) {
    redirect("/admin/login");
  }

  const sessionInfo = {
    adminId: validated.admin.id,
    name: validated.admin.name,
    email: validated.admin.email,
    role: validated.admin.role,
  };

  return (
    <AdminSessionProvider value={sessionInfo}>
      <div className="min-h-screen bg-slate-50 flex">
        <AdminSidebar adminName={validated.admin.name} role={validated.admin.role} />
        <div className="flex-1 min-w-0">
          <main className="p-6 md:p-8 max-w-6xl mx-auto">{children}</main>
        </div>
      </div>
    </AdminSessionProvider>
  );
}
