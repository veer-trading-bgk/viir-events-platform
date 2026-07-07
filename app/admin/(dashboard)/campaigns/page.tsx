"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/admin/empty-state";
import { ErrorBanner } from "@/components/admin/error-banner";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { CampaignFormDialog } from "@/components/admin/campaign-form-dialog";
import { CampaignAttributionDialog } from "@/components/admin/campaign-attribution-dialog";
import { useHasPermission } from "@/components/admin/admin-session-provider";
import { PERMISSION } from "@/lib/auth/permissions";
import { apiClient, ApiClientError } from "@/lib/admin-client/api-client";
import { useToast } from "@/hooks/use-toast";
import type { Campaign, CampaignStatus } from "@/types";

const STATUS_VARIANT: Record<CampaignStatus, "default" | "secondary" | "outline"> = {
  active: "default",
  paused: "secondary",
  ended: "outline",
};

export default function CampaignsPage() {
  const { toast } = useToast();
  const canManage = useHasPermission(PERMISSION.MANAGE_EVENTS);
  const canViewAttribution = useHasPermission(PERMISSION.VIEW_ANALYTICS);

  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Campaign | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Campaign | null>(null);
  const [attributionTarget, setAttributionTarget] = useState<Campaign | null>(null);

  function load() {
    setIsLoading(true);
    apiClient
      .get<{ campaigns: Campaign[] }>("/api/campaigns?limit=100")
      .then((result) => setCampaigns(result.data.campaigns))
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Failed to load campaigns"))
      .finally(() => setIsLoading(false));
  }

  useEffect(load, []);

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await apiClient.delete(`/api/campaigns/${deleteTarget.id}`);
      toast({ title: "Campaign deleted" });
      load();
    } catch (err) {
      toast({
        title: "Could not delete campaign",
        description: err instanceof ApiClientError ? err.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setDeleteTarget(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-slate-900">Campaigns</h1>
        {canManage && (
          <Button
            onClick={() => {
              setEditing(null);
              setIsFormOpen(true);
            }}
          >
            Add Campaign
          </Button>
        )}
      </div>

      {error && <ErrorBanner message={error} />}

      {isLoading ? (
        <Skeleton className="h-40" />
      ) : campaigns.length === 0 ? (
        <EmptyState title="No campaigns yet" description="Add a campaign to track UTM attribution for registrations." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Platform</TableHead>
              <TableHead>External ID</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {campaigns.map((campaign) => (
              <TableRow key={campaign.id}>
                <TableCell className="font-medium">{campaign.name}</TableCell>
                <TableCell>
                  <Badge variant="outline" className="capitalize">
                    {campaign.platform}
                  </Badge>
                </TableCell>
                <TableCell className="text-slate-500">{campaign.externalCampaignId ?? "—"}</TableCell>
                <TableCell>
                  <Badge variant={STATUS_VARIANT[campaign.status]} className="capitalize">
                    {campaign.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-right space-x-2">
                  {canViewAttribution && (
                    <Button variant="ghost" size="sm" onClick={() => setAttributionTarget(campaign)}>
                      Attribution
                    </Button>
                  )}
                  {canManage && (
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEditing(campaign);
                          setIsFormOpen(true);
                        }}
                      >
                        Edit
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setDeleteTarget(campaign)}>
                        Delete
                      </Button>
                    </>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <CampaignFormDialog open={isFormOpen} onOpenChange={setIsFormOpen} campaign={editing} onSaved={load} />

      <CampaignAttributionDialog
        campaign={attributionTarget}
        onOpenChange={(open) => !open && setAttributionTarget(null)}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete this campaign?"
        description={`"${deleteTarget?.name}" will be permanently removed. Past attribution records are not affected.`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
      />
    </div>
  );
}
