"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ErrorBanner } from "@/components/admin/error-banner";
import { apiClient, ApiClientError } from "@/lib/admin-client/api-client";
import type { Campaign, CampaignPlatform } from "@/types";

interface CampaignFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  campaign: Campaign | null;
  onSaved: () => void;
}

const PLATFORMS: CampaignPlatform[] = ["meta", "google", "whatsapp", "organic", "referral", "other"];

export function CampaignFormDialog({ open, onOpenChange, campaign, onSaved }: CampaignFormDialogProps) {
  const [name, setName] = useState("");
  const [platform, setPlatform] = useState<CampaignPlatform>("meta");
  const [externalCampaignId, setExternalCampaignId] = useState("");
  const [budgetAmount, setBudgetAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setName(campaign?.name ?? "");
      setPlatform(campaign?.platform ?? "meta");
      setExternalCampaignId(campaign?.externalCampaignId ?? "");
      setBudgetAmount(campaign?.budgetAmount?.toString() ?? "");
      setError(null);
    }
  }, [open, campaign]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setIsSubmitting(true);
    setError(null);
    try {
      const payload = {
        name: name.trim(),
        platform,
        externalCampaignId: externalCampaignId.trim() || undefined,
        budgetAmount: budgetAmount ? Number(budgetAmount) : undefined,
      };
      if (campaign) {
        await apiClient.put(`/api/campaigns/${campaign.id}`, payload);
      } else {
        await apiClient.post("/api/campaigns", payload);
      }
      onSaved();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to save campaign");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{campaign ? "Edit campaign" : "Add campaign"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          <div className="space-y-2">
            <Label htmlFor="campaign-name">Name</Label>
            <Input id="campaign-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label>Platform</Label>
            <Select value={platform} onValueChange={(v) => setPlatform(v as CampaignPlatform)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PLATFORMS.map((p) => (
                  <SelectItem key={p} value={p} className="capitalize">
                    {p}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="campaign-external-id">External campaign ID</Label>
            <Input
              id="campaign-external-id"
              value={externalCampaignId}
              onChange={(e) => setExternalCampaignId(e.target.value)}
              placeholder="Meta/Google Ads campaign ID, for reconciliation"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="campaign-budget">Budget</Label>
            <Input
              id="campaign-budget"
              type="number"
              min={0}
              value={budgetAmount}
              onChange={(e) => setBudgetAmount(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
