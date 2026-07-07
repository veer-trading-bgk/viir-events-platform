"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/admin/empty-state";
import { ErrorBanner } from "@/components/admin/error-banner";
import { RegistrationDetailDialog } from "@/components/admin/registration-detail-dialog";
import { apiClient, ApiClientError, downloadFile } from "@/lib/admin-client/api-client";
import { REGISTRATION_STATUS_VALUES } from "@/constants/registration";
import type { EventSummary, Registration } from "@/types";

interface EventsResponse {
  events: EventSummary[];
}
interface RegistrationsResponse {
  registrations: Registration[];
}

export default function RegistrationsPage() {
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [eventId, setEventId] = useState<string>("");
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [nextCursor, setNextCursor] = useState<string | undefined>();
  const [isLoadingEvents, setIsLoadingEvents] = useState(true);
  const [isLoadingRegistrations, setIsLoadingRegistrations] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selected, setSelected] = useState<Registration | null>(null);

  useEffect(() => {
    Promise.all([
      apiClient.get<EventsResponse>("/api/events?status=published&limit=50"),
      apiClient.get<EventsResponse>("/api/events?status=completed&limit=50"),
    ])
      .then(([published, completed]) => {
        const merged = [...published.data.events, ...completed.data.events];
        setEvents(merged);
        if (merged.length > 0) setEventId(merged[0].id);
      })
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Failed to load events"))
      .finally(() => setIsLoadingEvents(false));
  }, []);

  function loadRegistrations(id: string, cursor?: string, append = false) {
    if (!id) return;
    setIsLoadingRegistrations(true);
    const query = new URLSearchParams({ eventId: id, limit: "20" });
    if (cursor) query.set("cursor", cursor);
    apiClient
      .get<RegistrationsResponse>(`/api/registrations?${query.toString()}`)
      .then((result) => {
        setRegistrations((current) => (append ? [...current, ...result.data.registrations] : result.data.registrations));
        const meta = result.meta as { nextCursor?: string } | undefined;
        setNextCursor(meta?.nextCursor);
      })
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Failed to load registrations"))
      .finally(() => setIsLoadingRegistrations(false));
  }

  useEffect(() => {
    if (eventId) loadRegistrations(eventId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId]);

  const filtered = useMemo(() => {
    return registrations.filter((registration) => {
      const matchesStatus = statusFilter === "all" || registration.status === statusFilter;
      const query = search.trim().toLowerCase();
      const matchesSearch =
        !query || registration.name.toLowerCase().includes(query) || registration.email.toLowerCase().includes(query);
      return matchesStatus && matchesSearch;
    });
  }, [registrations, search, statusFilter]);

  function handleExport() {
    if (!eventId) return;
    downloadFile(`/api/registrations?eventId=${eventId}&format=csv`, `registrations-${eventId}.csv`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-slate-900">Registrations</h1>
        <Button variant="outline" onClick={handleExport} disabled={!eventId || registrations.length === 0}>
          Export CSV
        </Button>
      </div>

      {error && <ErrorBanner message={error} />}

      <div className="flex flex-wrap gap-3">
        <Select value={eventId} onValueChange={setEventId} disabled={isLoadingEvents || events.length === 0}>
          <SelectTrigger className="w-72">
            <SelectValue placeholder={isLoadingEvents ? "Loading events…" : "Select an event"} />
          </SelectTrigger>
          <SelectContent>
            {events.map((event) => (
              <SelectItem key={event.id} value={event.id}>
                {event.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Input
          placeholder="Search by name or email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-64"
        />

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {REGISTRATION_STATUS_VALUES.map((value) => (
              <SelectItem key={value} value={value} className="capitalize">
                {value.replace(/_/g, " ")}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {!isLoadingEvents && events.length === 0 ? (
        <EmptyState title="No published or completed events" description="Registrations appear here once an event has attendees." />
      ) : isLoadingRegistrations && registrations.length === 0 ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState title="No registrations match" description="Try a different search or status filter." />
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Registered</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((registration) => (
                <TableRow
                  key={registration.id}
                  className="cursor-pointer"
                  onClick={() => setSelected(registration)}
                >
                  <TableCell className="font-medium">{registration.name}</TableCell>
                  <TableCell>{registration.email}</TableCell>
                  <TableCell>{registration.phone}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="capitalize">
                      {registration.status.replace(/_/g, " ")}
                    </Badge>
                  </TableCell>
                  <TableCell>{new Date(registration.registeredAt).toLocaleDateString()}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {nextCursor && (
            <div className="flex justify-center">
              <Button
                variant="outline"
                onClick={() => loadRegistrations(eventId, nextCursor, true)}
                disabled={isLoadingRegistrations}
              >
                {isLoadingRegistrations ? "Loading…" : "Load more"}
              </Button>
            </div>
          )}
        </>
      )}

      <RegistrationDetailDialog registration={selected} onOpenChange={(open) => !open && setSelected(null)} />
    </div>
  );
}
