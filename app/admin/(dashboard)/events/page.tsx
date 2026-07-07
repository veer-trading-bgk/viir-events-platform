"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/admin/empty-state";
import { ErrorBanner } from "@/components/admin/error-banner";
import { EventStatusBadge } from "@/components/admin/event-status-badge";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { useHasPermission } from "@/components/admin/admin-session-provider";
import { PERMISSION } from "@/lib/auth/permissions";
import { apiClient, ApiClientError } from "@/lib/admin-client/api-client";
import { useToast } from "@/hooks/use-toast";
import { EVENT_STATUS, EVENT_STATUS_VALUES, type EventStatus } from "@/constants/event";
import type { EventSummary } from "@/types";

const STATUS_TABS = EVENT_STATUS_VALUES as EventStatus[];

interface EventsResponse {
  events: EventSummary[];
}

export default function EventsPage() {
  const { toast } = useToast();
  const canManage = useHasPermission(PERMISSION.MANAGE_EVENTS);
  const [status, setStatus] = useState<EventStatus>(EVENT_STATUS.PUBLISHED);
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<EventSummary | null>(null);

  const load = useCallback((forStatus: EventStatus) => {
    setIsLoading(true);
    setError(null);
    apiClient
      .get<EventsResponse>(`/api/events?status=${forStatus}&limit=50`)
      .then((result) => setEvents(result.data.events))
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Failed to load events"))
      .finally(() => setIsLoading(false));
  }, []);

  useEffect(() => {
    load(status);
  }, [status, load]);

  async function setEventStatus(event: EventSummary, nextStatus: EventStatus) {
    try {
      await apiClient.put(`/api/events/${event.id}`, { status: nextStatus });
      toast({ title: "Event updated", description: `"${event.title}" is now ${nextStatus}.` });
      load(status);
    } catch (err) {
      toast({
        title: "Could not update event",
        description: err instanceof ApiClientError ? err.message : "Please try again.",
        variant: "destructive",
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-slate-900">Events</h1>
        {canManage && (
          <Button asChild>
            <Link href="/admin/events/new">Create Event</Link>
          </Button>
        )}
      </div>

      <Tabs value={status} onValueChange={(v) => setStatus(v as EventStatus)}>
        <TabsList>
          {STATUS_TABS.map((tab) => (
            <TabsTrigger key={tab} value={tab} className="capitalize">
              {tab}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value={status} className="mt-4">
          {error && <ErrorBanner message={error} />}

          {isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : events.length === 0 ? (
            <EmptyState title={`No ${status} events`} description="Events will appear here once created." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Starts</TableHead>
                  <TableHead className="text-right">Registrations</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {events.map((event) => (
                  <TableRow key={event.id}>
                    <TableCell className="font-medium">{event.title}</TableCell>
                    <TableCell className="capitalize">{event.eventTypeKey.replace(/_/g, " ")}</TableCell>
                    <TableCell>{new Date(event.startsAt).toLocaleString()}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {event.registrationCount}
                      {event.capacity ? ` / ${event.capacity}` : ""}
                    </TableCell>
                    <TableCell>
                      <EventStatusBadge status={event.status} />
                    </TableCell>
                    <TableCell className="text-right space-x-2 whitespace-nowrap">
                      <Button asChild variant="ghost" size="sm">
                        <Link href={`/admin/events/${event.id}`}>{canManage ? "Edit" : "View"}</Link>
                      </Button>
                      {canManage && event.status === EVENT_STATUS.DRAFT && (
                        <Button variant="outline" size="sm" onClick={() => setEventStatus(event, EVENT_STATUS.PUBLISHED)}>
                          Publish
                        </Button>
                      )}
                      {canManage && event.status === EVENT_STATUS.PUBLISHED && (
                        <Button variant="outline" size="sm" onClick={() => setEventStatus(event, EVENT_STATUS.DRAFT)}>
                          Move to draft
                        </Button>
                      )}
                      {canManage && event.status !== EVENT_STATUS.CANCELLED && (
                        <Button variant="outline" size="sm" onClick={() => setCancelTarget(event)}>
                          Archive
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={cancelTarget !== null}
        onOpenChange={(open) => !open && setCancelTarget(null)}
        title="Archive this event?"
        description={`"${cancelTarget?.title}" will be cancelled. Existing registrations are kept, but the event will no longer accept new ones.`}
        confirmLabel="Archive event"
        destructive
        onConfirm={async () => {
          if (cancelTarget) {
            await setEventStatus(cancelTarget, EVENT_STATUS.CANCELLED);
          }
          setCancelTarget(null);
        }}
      />
    </div>
  );
}
