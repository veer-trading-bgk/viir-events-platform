"use client";

import { useEffect, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/admin/empty-state";
import { ErrorBanner } from "@/components/admin/error-banner";
import { apiClient, ApiClientError } from "@/lib/admin-client/api-client";
import type { EventAttributionBreakdown } from "@/lib/services";
import type { EventSummary } from "@/types";

interface EventsResponse {
  events: EventSummary[];
}

export default function AnalyticsPage() {
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [eventId, setEventId] = useState<string>("");
  const [isLoadingEvents, setIsLoadingEvents] = useState(true);
  const [eventsError, setEventsError] = useState<string | null>(null);

  const [breakdown, setBreakdown] = useState<EventAttributionBreakdown | null>(null);
  const [isLoadingBreakdown, setIsLoadingBreakdown] = useState(false);
  const [breakdownError, setBreakdownError] = useState<string | null>(null);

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
      .catch((err) => setEventsError(err instanceof ApiClientError ? err.message : "Failed to load events"))
      .finally(() => setIsLoadingEvents(false));
  }, []);

  useEffect(() => {
    if (!eventId) return;
    setIsLoadingBreakdown(true);
    setBreakdownError(null);
    apiClient
      .get<EventAttributionBreakdown>(`/api/admin/analytics/${eventId}`)
      .then((result) => setBreakdown(result.data))
      .catch((err) => setBreakdownError(err instanceof ApiClientError ? err.message : "Failed to load analytics"))
      .finally(() => setIsLoadingBreakdown(false));
  }, [eventId]);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-slate-900">Analytics</h1>
      <p className="text-sm text-slate-500">
        Registrations by source, full UTM breakdown, and the conversion trend for one event at a time.
      </p>

      {eventsError && <ErrorBanner message={eventsError} />}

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

      {!isLoadingEvents && events.length === 0 ? (
        <EmptyState title="No published or completed events" description="Analytics appear here once an event has registrations." />
      ) : breakdownError ? (
        <ErrorBanner message={breakdownError} />
      ) : isLoadingBreakdown || !breakdown ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      ) : breakdown.totalRegistrations === 0 ? (
        <EmptyState title="No registrations yet for this event" />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Registrations by Source</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {breakdown.bySource.map((entry) => (
                  <li key={entry.source} className="flex items-center justify-between text-sm">
                    <span className="capitalize text-slate-700">{entry.source}</span>
                    <span className="font-medium tabular-nums text-slate-900">{entry.count}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Conversion Trend</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={breakdown.conversionTrend}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={28} />
                    <Tooltip />
                    <Line type="monotone" dataKey="count" stroke="hsl(45 100% 45%)" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card className="md:col-span-2">
            <CardHeader>
              <CardTitle className="text-base">UTM Breakdown</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Source</TableHead>
                    <TableHead>Medium</TableHead>
                    <TableHead>Campaign</TableHead>
                    <TableHead className="text-right">Registrations</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {breakdown.utmBreakdown.map((entry) => (
                    <TableRow key={`${entry.utmSource}|${entry.utmMedium}|${entry.utmCampaign}`}>
                      <TableCell className="capitalize">{entry.utmSource}</TableCell>
                      <TableCell className="capitalize">{entry.utmMedium}</TableCell>
                      <TableCell>{entry.utmCampaign}</TableCell>
                      <TableCell className="text-right tabular-nums">{entry.count}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
