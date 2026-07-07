let userConfig = undefined
try {
  userConfig = await import('./v0-user-next.config')
} catch (e) {
  // ignore error
}

// Deliberately permissive on script-src/connect-src for GTM's own sake: GTM's entire purpose is
// letting marketers add new third-party tags from its UI with no code deploy. A stricter,
// nonce-based CSP would silently block any tag from a domain not already listed here — see
// docs/DEPLOYMENT.md's "Security Headers" section for the resulting operational trade-off, and
// what to do when a newly configured GTM tag doesn't fire.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://connect.facebook.net",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://www.google-analytics.com https://www.googletagmanager.com https://*.google-analytics.com https://connect.facebook.net",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ")

const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY },
  // Only meaningful over HTTPS (which is how this app is served everywhere except local dev) —
  // browsers ignore it on a plain-HTTP response, so it's safe to send unconditionally.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
]

/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    // No eslint config/dependency exists in this project (a fresh `next lint` run would launch
    // an interactive setup wizard, which hangs a non-interactive CI/Vercel build) — flipping
    // this to enforce lint-on-build needs a real eslint setup first, tracked as a follow-up in
    // docs/LAUNCH_CHECKLIST.md rather than done here (out of this milestone's "no architecture
    // changes" scope).
    ignoreDuringBuilds: true,
  },
  typescript: {
    // Was `true` (inherited from the original scaffold) — every milestone in this project has
    // been verified with a separate, clean `tsc --noEmit` pass, so enforcing it at build time
    // too closes the gap where a real type error could otherwise ship if that manual check were
    // ever skipped.
    ignoreBuildErrors: false,
  },
  images: {
    // Hero images, speaker photos, and the site logo are arbitrary admin-supplied URLs (see
    // Speaker/Venue/Event `heroImageUrl`/`photoUrl` fields — there is no fixed CDN allowlist to
    // enumerate), so remote optimization is scoped by protocol rather than hostname. Next.js
    // 14.2.35 (the latest 14.x patch as of this writing) still carries a known image-optimizer
    // DoS advisory for this exact wildcard pattern — accepted here because `heroImageUrl`/
    // `photoUrl` are only settable by an authenticated `MANAGE_EVENTS` admin, not public input;
    // see docs/DEPLOYMENT.md's Security Headers/known-advisories note.
    remotePatterns: [{ protocol: "https", hostname: "**" }],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: SECURITY_HEADERS,
      },
    ]
  },
  experimental: {
    webpackBuildWorker: true,
    parallelServerBuildTraces: true,
    parallelServerCompiles: true,
  },
}

mergeConfig(nextConfig, userConfig)

function mergeConfig(nextConfig, userConfig) {
  if (!userConfig) {
    return
  }

  for (const key in userConfig) {
    if (
      typeof nextConfig[key] === 'object' &&
      !Array.isArray(nextConfig[key])
    ) {
      nextConfig[key] = {
        ...nextConfig[key],
        ...userConfig[key],
      }
    } else {
      nextConfig[key] = userConfig[key]
    }
  }
}

export default nextConfig
