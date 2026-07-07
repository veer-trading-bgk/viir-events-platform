"use client";

import { useEffect, useState } from "react";
import { EventForm } from "@/components/admin/event-form";
import { ErrorBanner } from "@/components/admin/error-banner";
import { Skeleton } from "@/components/ui/skeleton";
import { apiClient, ApiClientError } from "@/lib/admin-client/api-client";
import type { Speaker, Venue } from "@/types";

export default function NewEventPage() {
  const [speakers, setSpeakers] = useState<Speaker[]>([]);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiClient.get<{ speakers: Speaker[] }>("/api/speakers?limit=100"),
      apiClient.get<{ venues: Venue[] }>("/api/venues?limit=100"),
    ])
      .then(([speakerResult, venueResult]) => {
        setSpeakers(speakerResult.data.speakers);
        setVenues(venueResult.data.venues);
      })
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Failed to load form data"))
      .finally(() => setIsLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-slate-900">Create Event</h1>
      {error && <ErrorBanner message={error} />}
      {isLoading ? (
        <Skeleton className="h-96 max-w-2xl" />
      ) : (
        <EventForm mode="create" speakers={speakers} venues={venues} />
      )}
    </div>
  );
}
