"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ErrorBanner } from "@/components/admin/error-banner";
import { apiClient, ApiClientError } from "@/lib/admin-client/api-client";
import type { Venue, VenueType } from "@/types";

interface VenueFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  venue: Venue | null;
  onSaved: () => void;
}

export function VenueFormDialog({ open, onOpenChange, venue, onSaved }: VenueFormDialogProps) {
  const [name, setName] = useState("");
  const [type, setType] = useState<VenueType>("online");
  const [platform, setPlatform] = useState("");
  const [joinUrl, setJoinUrl] = useState("");
  const [addressLine, setAddressLine] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setName(venue?.name ?? "");
      setType(venue?.type ?? "online");
      setPlatform(venue?.platform ?? "");
      setJoinUrl(venue?.joinUrl ?? "");
      setAddressLine(venue?.addressLine ?? "");
      setError(null);
    }
  }, [open, venue]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setIsSubmitting(true);
    setError(null);
    try {
      const payload = {
        name: name.trim(),
        type,
        platform: platform.trim() || undefined,
        joinUrl: joinUrl.trim() || undefined,
        addressLine: addressLine.trim() || undefined,
      };
      if (venue) {
        await apiClient.put(`/api/venues/${venue.id}`, payload);
      } else {
        await apiClient.post("/api/venues", payload);
      }
      onSaved();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to save venue");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{venue ? "Edit venue" : "Add venue"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          <div className="space-y-2">
            <Label htmlFor="venue-name">Name</Label>
            <Input id="venue-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label>Type</Label>
            <Select value={type} onValueChange={(v) => setType(v as VenueType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="online">Online</SelectItem>
                <SelectItem value="physical">Physical</SelectItem>
                <SelectItem value="hybrid">Hybrid</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {type !== "physical" && (
            <>
              <div className="space-y-2">
                <Label htmlFor="venue-platform">Platform (e.g. Zoom, YouTube Live)</Label>
                <Input id="venue-platform" value={platform} onChange={(e) => setPlatform(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="venue-join-url">Join URL</Label>
                <Input id="venue-join-url" type="url" value={joinUrl} onChange={(e) => setJoinUrl(e.target.value)} />
              </div>
            </>
          )}
          {type !== "online" && (
            <div className="space-y-2">
              <Label htmlFor="venue-address">Address</Label>
              <Input id="venue-address" value={addressLine} onChange={(e) => setAddressLine(e.target.value)} />
            </div>
          )}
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
