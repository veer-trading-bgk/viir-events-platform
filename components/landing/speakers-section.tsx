import Image from "next/image";
import { Instagram, Linkedin, Twitter, Youtube, Globe } from "lucide-react";
import { TrackedLink } from "@/components/analytics/tracked-link";
import { ANALYTICS_EVENT } from "@/lib/analytics/events";
import type { Speaker } from "@/types";

const SOCIAL_ICONS = {
  linkedin: Linkedin,
  twitter: Twitter,
  instagram: Instagram,
  youtube: Youtube,
  website: Globe,
} as const;

export function SpeakersSection({ speakers }: { speakers: Speaker[] }) {
  return (
    <section
      id="speaker"
      aria-labelledby="speaker-heading"
      className="mx-auto max-w-3xl px-4 py-16 sm:px-6"
    >
      <h2 id="speaker-heading" className="font-display text-2xl font-bold text-foreground sm:text-3xl">
        {speakers.length > 1 ? "Your speakers" : "Your speaker"}
      </h2>
      <div className="mt-8 space-y-8">
        {speakers.map((speaker) => (
          <div key={speaker.id} className="flex flex-col gap-5 sm:flex-row sm:items-start">
            {speaker.photoUrl ? (
              <Image
                src={speaker.photoUrl}
                alt={speaker.name}
                width={96}
                height={96}
                className="h-24 w-24 shrink-0 rounded-full border-2 border-primary/40 object-cover"
              />
            ) : (
              <div
                aria-hidden="true"
                className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full border-2 border-primary/40 bg-secondary font-display text-2xl font-semibold text-primary"
              >
                {speaker.name
                  .split(" ")
                  .map((part) => part[0])
                  .slice(0, 2)
                  .join("")}
              </div>
            )}
            <div className="space-y-2">
              <h3 className="font-display text-lg font-semibold text-foreground">{speaker.name}</h3>
              {speaker.credentials.length > 0 && (
                <p className="text-sm font-medium text-primary">{speaker.credentials.join(" · ")}</p>
              )}
              {speaker.bio && <p className="text-sm leading-relaxed text-muted-foreground">{speaker.bio}</p>}
              {Object.keys(speaker.socialLinks).length > 0 && (
                <div className="flex gap-3 pt-1">
                  {(Object.entries(speaker.socialLinks) as [keyof typeof SOCIAL_ICONS, string][]).map(
                    ([platform, url]) => {
                      const Icon = SOCIAL_ICONS[platform];
                      if (!Icon || !url) return null;
                      return (
                        <TrackedLink
                          key={platform}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-muted-foreground transition-colors hover:text-primary"
                          aria-label={`${speaker.name} on ${platform}`}
                          eventName={ANALYTICS_EVENT.OUTBOUND_CLICK}
                          eventParams={{ destination: "speaker_social", platform }}
                        >
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </TrackedLink>
                      );
                    }
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
