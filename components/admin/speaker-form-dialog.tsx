"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ErrorBanner } from "@/components/admin/error-banner";
import { apiClient, ApiClientError } from "@/lib/admin-client/api-client";
import type { Speaker } from "@/types";

interface SpeakerFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  speaker: Speaker | null;
  onSaved: () => void;
}

export function SpeakerFormDialog({ open, onOpenChange, speaker, onSaved }: SpeakerFormDialogProps) {
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setName(speaker?.name ?? "");
      setBio(speaker?.bio ?? "");
      setPhotoUrl(speaker?.photoUrl ?? "");
      setError(null);
    }
  }, [open, speaker]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setIsSubmitting(true);
    setError(null);
    try {
      const payload = { name: name.trim(), bio: bio.trim() || undefined, photoUrl: photoUrl.trim() || undefined };
      if (speaker) {
        await apiClient.put(`/api/speakers/${speaker.id}`, payload);
      } else {
        await apiClient.post("/api/speakers", payload);
      }
      onSaved();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to save speaker");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{speaker ? "Edit speaker" : "Add speaker"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          <div className="space-y-2">
            <Label htmlFor="speaker-name">Name</Label>
            <Input id="speaker-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="speaker-bio">Bio</Label>
            <Textarea id="speaker-bio" rows={4} value={bio} onChange={(e) => setBio(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="speaker-photo">Photo URL</Label>
            <Input id="speaker-photo" type="url" value={photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} />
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
