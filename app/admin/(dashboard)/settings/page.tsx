"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorBanner } from "@/components/admin/error-banner";
import { apiClient, ApiClientError } from "@/lib/admin-client/api-client";
import { useToast } from "@/hooks/use-toast";
import type { SiteSettings, SiteSocialLinks } from "@/types";

/** Blank strings can't pass the API's `.url()`/`.email()` validators (which run even though
 *  the fields are optional) — trim to `undefined` before sending so "leave it blank" behaves
 *  as "don't set this," not as a validation error. */
function orUndefined(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export default function SettingsPage() {
  const { toast } = useToast();

  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [siteName, setSiteName] = useState("");
  const [defaultTimezone, setDefaultTimezone] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [complianceDisclaimer, setComplianceDisclaimer] = useState("");
  const [socialLinks, setSocialLinks] = useState<SiteSocialLinks>({});
  const [defaultOgImageUrl, setDefaultOgImageUrl] = useState("");
  const [defaultMetaPixelId, setDefaultMetaPixelId] = useState("");
  const [defaultGa4Id, setDefaultGa4Id] = useState("");
  const [defaultGtmId, setDefaultGtmId] = useState("");

  function applySettings(data: SiteSettings) {
    setSettings(data);
    setSiteName(data.siteName ?? "");
    setDefaultTimezone(data.defaultTimezone ?? "");
    setContactEmail(data.contactEmail ?? "");
    setContactPhone(data.contactPhone ?? "");
    setComplianceDisclaimer(data.complianceDisclaimer ?? "");
    setSocialLinks(data.socialLinks ?? {});
    setDefaultOgImageUrl(data.defaultOgImageUrl ?? "");
    setDefaultMetaPixelId(data.defaultMetaPixelId ?? "");
    setDefaultGa4Id(data.defaultGa4Id ?? "");
    setDefaultGtmId(data.defaultGtmId ?? "");
  }

  useEffect(() => {
    apiClient
      .get<SiteSettings>("/api/settings")
      .then((result) => applySettings(result.data))
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Failed to load settings"))
      .finally(() => setIsLoading(false));
  }, []);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    setError(null);
    try {
      const result = await apiClient.put<SiteSettings>("/api/settings", {
        siteName: siteName.trim(),
        defaultTimezone: defaultTimezone.trim(),
        contactEmail: orUndefined(contactEmail),
        contactPhone: orUndefined(contactPhone),
        complianceDisclaimer: orUndefined(complianceDisclaimer),
        socialLinks: {
          facebook: orUndefined(socialLinks.facebook ?? ""),
          instagram: orUndefined(socialLinks.instagram ?? ""),
          linkedin: orUndefined(socialLinks.linkedin ?? ""),
          twitter: orUndefined(socialLinks.twitter ?? ""),
        },
        defaultOgImageUrl: orUndefined(defaultOgImageUrl),
        defaultMetaPixelId: orUndefined(defaultMetaPixelId),
        defaultGa4Id: orUndefined(defaultGa4Id),
        defaultGtmId: orUndefined(defaultGtmId),
      });
      applySettings(result.data);
      toast({ title: "Settings saved" });
    } catch (err) {
      const message = err instanceof ApiClientError ? err.message : "Failed to save settings";
      setError(message);
      toast({ title: "Could not save settings", description: message, variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold text-slate-900">Site Settings</h1>
        <Skeleton className="h-96" />
      </div>
    );
  }

  if (error && !settings) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold text-slate-900">Site Settings</h1>
        <ErrorBanner message={error} />
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-slate-900">Site Settings</h1>
        <Button type="submit" disabled={isSaving}>
          {isSaving ? "Saving…" : "Save changes"}
        </Button>
      </div>

      {error && <ErrorBanner message={error} />}

      <Card>
        <CardHeader>
          <CardTitle>Branding</CardTitle>
          <CardDescription>Site name and defaults used across the events platform.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="site-name">Site name</Label>
            <Input id="site-name" value={siteName} onChange={(e) => setSiteName(e.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="default-timezone">Default timezone</Label>
            <Input
              id="default-timezone"
              value={defaultTimezone}
              onChange={(e) => setDefaultTimezone(e.target.value)}
              placeholder="Asia/Kolkata"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="compliance-disclaimer">Compliance disclaimer</Label>
            <Textarea
              id="compliance-disclaimer"
              value={complianceDisclaimer}
              onChange={(e) => setComplianceDisclaimer(e.target.value)}
              placeholder="Shown on event and registration pages, e.g. risk disclosures."
              rows={3}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Contact details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="contact-email">Contact email</Label>
            <Input
              id="contact-email"
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="contact-phone">Contact phone</Label>
            <Input id="contact-phone" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Social links</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {(["facebook", "instagram", "linkedin", "twitter"] as const).map((platform) => (
            <div key={platform} className="space-y-2">
              <Label htmlFor={`social-${platform}`} className="capitalize">
                {platform}
              </Label>
              <Input
                id={`social-${platform}`}
                type="url"
                value={socialLinks[platform] ?? ""}
                onChange={(e) => setSocialLinks((prev) => ({ ...prev, [platform]: e.target.value }))}
                placeholder={`https://${platform}.com/...`}
              />
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>SEO defaults</CardTitle>
          <CardDescription>Fallback OG image and tracking IDs applied when an event doesn't set its own.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="og-image">Default OG image URL</Label>
            <Input
              id="og-image"
              type="url"
              value={defaultOgImageUrl}
              onChange={(e) => setDefaultOgImageUrl(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="meta-pixel">Meta Pixel ID</Label>
            <Input id="meta-pixel" value={defaultMetaPixelId} onChange={(e) => setDefaultMetaPixelId(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ga4-id">GA4 Measurement ID</Label>
            <Input id="ga4-id" value={defaultGa4Id} onChange={(e) => setDefaultGa4Id(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="gtm-id">GTM Container ID</Label>
            <Input id="gtm-id" value={defaultGtmId} onChange={(e) => setDefaultGtmId(e.target.value)} />
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
