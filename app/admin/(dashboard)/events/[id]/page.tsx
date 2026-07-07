"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { EventForm } from "@/components/admin/event-form";
import { ErrorBanner } from "@/components/admin/error-banner";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { useHasPermission } from "@/components/admin/admin-session-provider";
import { PERMISSION } from "@/lib/auth/permissions";
import { apiClient, ApiClientError } from "@/lib/admin-client/api-client";
import type { Event, Speaker, Venue } from "@/types";

export default function EditEventPage() {
  const params = useParams<{ id: string }>();
  const canManage = useHasPermission(PERMISSION.MANAGE_EVENTS);

  const [event, setEvent] = useState<Event | null>(null);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [currentSpeakers, setCurrentSpeakers] = useState<Speaker[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiClient.get<Event>(`/api/events/${params.id}`),
      apiClient.get<{ venues: Venue[] }>("/api/venues?limit=100"),
      apiClient.get<{ speakers: Speaker[] }>(`/api/events/${params.id}/speakers`),
    ])
      .then(([eventResult, venueResult, speakersResult]) => {
        setEvent(eventResult.data);
        setVenues(venueResult.data.venues);
        setCurrentSpeakers(speakersResult.data.speakers);
      })
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Failed to load event"))
      .finally(() => setIsLoading(false));
  }, [params.id]);

  if (isLoading) return <Skeleton className="h-96 max-w-2xl" />;
  if (error) return <ErrorBanner message={error} />;
  if (!event) return <ErrorBanner message="Event not found" />;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-slate-900">{event.title}</h1>

      {currentSpeakers.length > 0 && (
        <div className="flex items-center gap-2">
          <span className="text-sm text-slate-500">Speakers:</span>
          {currentSpeakers.map((speaker) => (
            <Badge key={speaker.id} variant="secondary">
              {speaker.name}
            </Badge>
          ))}
        </div>
      )}
      <p className="text-xs text-slate-500">
        Speaker assignment can only be set when an event is first created in this version of the
        dashboard.
      </p>

      <EventForm mode="edit" initialEvent={event} speakers={[]} venues={venues} readOnly={!canManage} />
    </div>
  );
}
