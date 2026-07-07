"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ErrorBanner } from "@/components/admin/error-banner";
import { useToast } from "@/hooks/use-toast";
import { apiClient, ApiClientError } from "@/lib/admin-client/api-client";
import { zonedTimeToUtcIso, isoToZonedInputValue, DEFAULT_TIMEZONE } from "@/lib/timezone";
import { EVENT_TYPE_LABELS, EVENT_TYPE_VALUES, type EventTypeKey } from "@/constants/event";
import type { Event, Speaker, Venue } from "@/types";

interface EventFormProps {
  mode: "create" | "edit";
  initialEvent?: Event;
  speakers: Speaker[];
  venues: Venue[];
  readOnly?: boolean;
}

const TIMEZONE_OPTIONS = ["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "UTC"];

export function EventForm({ mode, initialEvent, speakers, venues, readOnly = false }: EventFormProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [title, setTitle] = useState(initialEvent?.title ?? "");
  const [shortDescription, setShortDescription] = useState(initialEvent?.shortDescription ?? "");
  const [description, setDescription] = useState(initialEvent?.description ?? "");
  const [eventTypeKey, setEventTypeKey] = useState<EventTypeKey>(initialEvent?.eventTypeKey ?? "webinar");
  const [venueId, setVenueId] = useState(initialEvent?.venueId ?? "");
  const [speakerIds, setSpeakerIds] = useState<string[]>([]);
  const [timezone, setTimezone] = useState(initialEvent?.timezone ?? DEFAULT_TIMEZONE);
  const [startsAtLocal, setStartsAtLocal] = useState(
    initialEvent ? isoToZonedInputValue(initialEvent.startsAt, initialEvent.timezone) : ""
  );
  const [endsAtLocal, setEndsAtLocal] = useState(
    initialEvent?.endsAt ? isoToZonedInputValue(initialEvent.endsAt, initialEvent.timezone) : ""
  );
  const [capacity, setCapacity] = useState(initialEvent?.capacity?.toString() ?? "");
  const [heroImageUrl, setHeroImageUrl] = useState(initialEvent?.heroImageUrl ?? "");
  const [isFree, setIsFree] = useState(initialEvent?.isFree ?? true);
  const [priceAmount, setPriceAmount] = useState(initialEvent?.priceAmount?.toString() ?? "");
  const [priceCurrency, setPriceCurrency] = useState(initialEvent?.priceCurrency ?? "INR");
  const [status, setStatus] = useState(initialEvent?.status ?? "draft");

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function toggleSpeaker(id: string) {
    setSpeakerIds((current) => (current.includes(id) ? current.filter((s) => s !== id) : [...current, id]));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (!title.trim() || !startsAtLocal) {
      setError("Title and start date/time are required.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        title: title.trim(),
        shortDescription: shortDescription.trim() || undefined,
        description: description.trim() || undefined,
        eventTypeKey,
        venueId: venueId || undefined,
        startsAt: zonedTimeToUtcIso(startsAtLocal, timezone),
        endsAt: endsAtLocal ? zonedTimeToUtcIso(endsAtLocal, timezone) : undefined,
        timezone,
        capacity: capacity ? Number(capacity) : undefined,
        heroImageUrl: heroImageUrl.trim() || undefined,
        isFree,
        priceAmount: isFree ? undefined : priceAmount ? Number(priceAmount) : undefined,
        priceCurrency: isFree ? undefined : priceCurrency || undefined,
      };

      if (mode === "create") {
        payload.speakerIds = speakerIds.length ? speakerIds : undefined;
        const result = await apiClient.post<Event>("/api/events", payload);
        toast({ title: "Event created", description: `"${result.data.title}" was created as a draft.` });
        router.push(`/admin/events/${result.data.id}`);
      } else if (initialEvent) {
        payload.status = status;
        const result = await apiClient.put<Event>(`/api/events/${initialEvent.id}`, payload);
        toast({ title: "Event updated", description: `"${result.data.title}" was saved.` });
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to save event");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-2xl">
      {error && <ErrorBanner message={error} />}

      {mode === "edit" && initialEvent && (
        <div className="space-y-2">
          <Label>Slug</Label>
          <Input value={initialEvent.slug} disabled readOnly />
          <p className="text-xs text-slate-500">Slugs are set once at creation and never change, to keep URLs stable.</p>
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="title">Title</Label>
        <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} disabled={readOnly} required />
      </div>

      <div className="space-y-2">
        <Label htmlFor="shortDescription">Short description</Label>
        <Input
          id="shortDescription"
          value={shortDescription}
          onChange={(e) => setShortDescription(e.target.value)}
          disabled={readOnly}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="description">Description</Label>
        <Textarea
          id="description"
          rows={5}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={readOnly}
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Event type</Label>
          <Select value={eventTypeKey} onValueChange={(v) => setEventTypeKey(v as EventTypeKey)} disabled={readOnly}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {EVENT_TYPE_VALUES.map((key) => (
                <SelectItem key={key} value={key}>
                  {EVENT_TYPE_LABELS[key]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label>Venue</Label>
          <Select value={venueId} onValueChange={setVenueId} disabled={readOnly}>
            <SelectTrigger>
              <SelectValue placeholder="No venue selected" />
            </SelectTrigger>
            <SelectContent>
              {venues.map((venue) => (
                <SelectItem key={venue.id} value={venue.id}>
                  {venue.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {mode === "create" && (
        <div className="space-y-2">
          <Label>Speakers</Label>
          <div className="border rounded-md p-3 space-y-2 max-h-40 overflow-y-auto">
            {speakers.length === 0 && <p className="text-sm text-slate-500">No speakers yet.</p>}
            {speakers.map((speaker) => (
              <label key={speaker.id} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={speakerIds.includes(speaker.id)}
                  onCheckedChange={() => toggleSpeaker(speaker.id)}
                  disabled={readOnly}
                />
                {speaker.name}
              </label>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-3 gap-4">
        <div className="space-y-2">
          <Label htmlFor="startsAt">Date &amp; time</Label>
          <Input
            id="startsAt"
            type="datetime-local"
            value={startsAtLocal}
            onChange={(e) => setStartsAtLocal(e.target.value)}
            disabled={readOnly}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="endsAt">Ends (optional)</Label>
          <Input
            id="endsAt"
            type="datetime-local"
            value={endsAtLocal}
            onChange={(e) => setEndsAtLocal(e.target.value)}
            disabled={readOnly}
          />
        </div>
        <div className="space-y-2">
          <Label>Timezone</Label>
          <Select value={timezone} onValueChange={setTimezone} disabled={readOnly}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TIMEZONE_OPTIONS.map((tz) => (
                <SelectItem key={tz} value={tz}>
                  {tz}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <p className="text-xs text-slate-500 -mt-4">
        Registration closes automatically once the event starts — there is no separate registration
        window.
      </p>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="capacity">Capacity (blank = unlimited)</Label>
          <Input
            id="capacity"
            type="number"
            min={1}
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
            disabled={readOnly}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="heroImageUrl">Banner image URL</Label>
          <Input
            id="heroImageUrl"
            type="url"
            value={heroImageUrl}
            onChange={(e) => setHeroImageUrl(e.target.value)}
            disabled={readOnly}
          />
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Switch checked={isFree} onCheckedChange={setIsFree} disabled={readOnly} />
        <Label>{isFree ? "Free event" : "Paid event"}</Label>
      </div>

      {!isFree && (
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="priceAmount">Price</Label>
            <Input
              id="priceAmount"
              type="number"
              min={0}
              step="0.01"
              value={priceAmount}
              onChange={(e) => setPriceAmount(e.target.value)}
              disabled={readOnly}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="priceCurrency">Currency</Label>
            <Input
              id="priceCurrency"
              value={priceCurrency}
              onChange={(e) => setPriceCurrency(e.target.value.toUpperCase())}
              maxLength={3}
              disabled={readOnly}
            />
          </div>
        </div>
      )}

      {mode === "edit" && (
        <div className="space-y-2">
          <Label>Status</Label>
          <Select value={status} onValueChange={(v) => setStatus(v as Event["status"])} disabled={readOnly}>
            <SelectTrigger className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="published">Published</SelectItem>
              <SelectItem value="cancelled">Cancelled / Archived</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}

      {!readOnly && (
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Saving…" : mode === "create" ? "Create event" : "Save changes"}
        </Button>
      )}
    </form>
  );
}
