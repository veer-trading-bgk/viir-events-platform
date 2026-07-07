"use client";

import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/admin/empty-state";
import { ErrorBanner } from "@/components/admin/error-banner";
import { apiClient, ApiClientError } from "@/lib/admin-client/api-client";
import type { CampaignAttributionSummary } from "@/lib/services";
import type { Campaign } from "@/types";

/** Displays registrations attributed to a campaign via the existing `GET /api/campaigns/:id/
 *  attribution` endpoint (backed by the GSI2 `CAMPAIGN#<id>` query already built in Milestone
 *  3) — "display attribution data from the existing backend," not a new analytics feature. */
export function CampaignAttributionDialog({
  campaign,
  onOpenChange,
}: {
  campaign: Campaign | null;
  onOpenChange: (open: boolean) => void;
}) {
  const [summary, setSummary] = useState<CampaignAttributionSummary | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!campaign) {
      setSummary(null);
      return;
    }
    setIsLoading(true);
    setError(null);
    apiClient
      .get<CampaignAttributionSummary>(`/api/campaigns/${campaign.id}/attribution?limit=20`)
      .then((result) => setSummary(result.data))
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Failed to load attribution data"))
      .finally(() => setIsLoading(false));
  }, [campaign]);

  return (
    <Dialog open={campaign !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Attribution — {campaign?.name}</DialogTitle>
        </DialogHeader>
        {isLoading ? (
          <Skeleton className="h-32" />
        ) : error ? (
          <ErrorBanner message={error} />
        ) : summary && summary.registrations.length > 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-slate-500">
              {summary.registrationsInPage} registration{summary.registrationsInPage === 1 ? "" : "s"} attributed
              {summary.nextCursor ? " (more available)" : ""}.
            </p>
            <ul className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
              {summary.registrations.map((registration) => (
                <li key={registration.id} className="py-2 text-sm flex justify-between">
                  <span>{registration.name}</span>
                  <span className="text-slate-500">{new Date(registration.registeredAt).toLocaleDateString()}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <EmptyState title="No attributed registrations yet" />
        )}
      </DialogContent>
    </Dialog>
  );
}
