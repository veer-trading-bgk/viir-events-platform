/**
 * Route path constants — public, admin, and API. Centralizing these means a path never needs
 * to be typed as a string literal more than once across the codebase.
 *
 * Paths mirror SYSTEM_ARCHITECTURE.md §2/§3 exactly. See docs/API_SPEC.md for the two path
 * corrections made alongside this milestone (auth endpoints namespaced under `/api/auth`, and
 * the public slug lookup namespaced under `/api/events/slug/:slug` to avoid a Next.js dynamic
 * route segment collision with `/api/events/:id`).
 */

export const PUBLIC_ROUTES = {
  HOME: "/",
  EVENTS: "/events",
  EVENT_DETAIL: (slug: string) => `/events/${slug}`,
  EVENT_THANK_YOU: (slug: string) => `/events/${slug}/thank-you`,
} as const;

export const ADMIN_ROUTES = {
  LOGIN: "/admin/login",
  DASHBOARD: "/admin",
  EVENTS: "/admin/events",
  EVENT_NEW: "/admin/events/new",
  EVENT_EDIT: (id: string) => `/admin/events/${id}`,
  REGISTRATIONS: "/admin/registrations",
  ANALYTICS: "/admin/analytics",
  SETTINGS: "/admin/settings",
} as const;

export const API_ROUTES = {
  EVENTS: "/api/events",
  EVENT_BY_ID: (id: string) => `/api/events/${id}`,
  EVENT_BY_SLUG: (slug: string) => `/api/events/slug/${slug}`,
  REGISTER: "/api/register",
  REGISTRATIONS: "/api/registrations",
  REGISTRATION_BY_ID: (id: string) => `/api/registrations/${id}`,
  LOGIN: "/api/auth/login",
  LOGOUT: "/api/auth/logout",
  ANALYTICS: "/api/analytics",
  SETTINGS: "/api/settings",
} as const;
