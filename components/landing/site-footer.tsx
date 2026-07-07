import Link from "next/link";
import { Facebook, Instagram, Linkedin, Mail, Phone, Twitter } from "lucide-react";
import { TrackedLink } from "@/components/analytics/tracked-link";
import { ANALYTICS_EVENT } from "@/lib/analytics/events";
import type { PublicSiteSettings } from "@/types";

const SOCIAL_ICONS = { facebook: Facebook, instagram: Instagram, linkedin: Linkedin, twitter: Twitter } as const;

export function SiteFooter({ settings }: { settings: PublicSiteSettings | null }) {
  const siteName = settings?.siteName ?? "Viir Trading";
  const hasContact = Boolean(settings?.contactEmail || settings?.contactPhone);
  const socialEntries = settings
    ? (Object.entries(settings.socialLinks) as [keyof typeof SOCIAL_ICONS, string | undefined][]).filter(
        ([, url]) => Boolean(url)
      )
    : [];

  return (
    <footer className="border-t border-white/10 bg-black">
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <div className="flex flex-col gap-8 sm:flex-row sm:justify-between">
          <div>
            <p className="font-display text-lg font-semibold text-white">{siteName}</p>
          </div>

          {hasContact && (
            <div className="space-y-2 text-sm text-neutral-400">
              {settings?.contactEmail && (
                <a href={`mailto:${settings.contactEmail}`} className="flex items-center gap-2 hover:text-white">
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  {settings.contactEmail}
                </a>
              )}
              {settings?.contactPhone && (
                <a href={`tel:${settings.contactPhone}`} className="flex items-center gap-2 hover:text-white">
                  <Phone className="h-4 w-4" aria-hidden="true" />
                  {settings.contactPhone}
                </a>
              )}
            </div>
          )}

          {socialEntries.length > 0 && (
            <div className="flex gap-4">
              {socialEntries.map(([platform, url]) => {
                const Icon = SOCIAL_ICONS[platform];
                if (!Icon || !url) return null;
                return (
                  <TrackedLink
                    key={platform}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${siteName} on ${platform}`}
                    className="text-neutral-400 transition-colors hover:text-primary"
                    eventName={ANALYTICS_EVENT.OUTBOUND_CLICK}
                    eventParams={{ destination: "social", platform }}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </TrackedLink>
                );
              })}
            </div>
          )}
        </div>

        {settings?.complianceDisclaimer && (
          <p className="mt-8 whitespace-pre-line border-t border-white/10 pt-6 text-xs leading-relaxed text-neutral-400">
            {settings.complianceDisclaimer}
          </p>
        )}

        <p className="mt-8 text-xs text-neutral-400">
          &copy; {new Date().getFullYear()} {siteName}.{" "}
          <Link href="/admin/login" className="text-neutral-400 hover:text-white">
            Admin
          </Link>
        </p>
      </div>
    </footer>
  );
}
