"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiClient, ApiClientError } from "@/lib/admin-client/api-client";
import type { AnalyticsOverview, DashboardSummary } from "@/lib/services";
import { StatCard } from "@/components/admin/stat-card";
import { ErrorBanner } from "@/components/admin/error-banner";
import { EmptyState } from "@/components/admin/empty-state";
import { useHasPermission } from "@/components/admin/admin-session-provider";
import { PERMISSION } from "@/lib/auth/permissions";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default function DashboardPage() {
  const canViewAnalytics = useHasPermission(PERMISSION.VIEW_ANALYTICS);

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const [analytics, setAnalytics] = useState<AnalyticsOverview | null>(null);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);
  const [isAnalyticsLoading, setIsAnalyticsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    apiClient
      .get<DashboardSummary>("/api/admin/dashboard")
      .then((result) => {
        if (!cancelled) setSummary(result.data);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiClientError ? err.message : "Failed to load dashboard");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!canViewAnalytics) {
      setIsAnalyticsLoading(false);
      return;
    }
    let cancelled = false;
    setIsAnalyticsLoading(true);
    apiClient
      .get<AnalyticsOverview>("/api/admin/analytics")
      .then((result) => {
        if (!cancelled) setAnalytics(result.data);
      })
      .catch((err) => {
        if (!cancelled) setAnalyticsError(err instanceof ApiClientError ? err.message : "Failed to load analytics");
      })
      .finally(() => {
        if (!cancelled) setIsAnalyticsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [canViewAnalytics]);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-slate-900">Dashboard</h1>

      {error && <ErrorBanner message={error} />}

      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-24" />
          ))}
        </div>
      ) : summary ? (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatCard label="Total Events" value={summary.totalEvents} />
            <StatCard label="Upcoming Events" value={summary.upcomingEvents} />
            <StatCard label="Total Registrations" value={summary.totalRegistrations} />
            <StatCard
              label="Published"
              value={summary.eventStatusSummary.published ?? 0}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Event Status Summary</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              {Object.entries(summary.eventStatusSummary).map(([status, count]) => (
                <Badge key={status} variant="secondary" className="capitalize">
                  {status}: {count}
                </Badge>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recent Registrations</CardTitle>
            </CardHeader>
            <CardContent>
              {summary.recentRegistrations.length === 0 ? (
                <EmptyState title="No registrations yet" description="New sign-ups will appear here." />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {summary.recentRegistrations.map((registration) => (
                    <li key={registration.registrationId} className="py-3 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">{registration.name}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {registration.email} ·{" "}
                          <Link href={`/admin/events/${registration.eventId}`} className="underline">
                            {registration.eventTitle}
                          </Link>
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <Badge variant="outline" className="capitalize">
                          {registration.status.replace(/_/g, " ")}
                        </Badge>
                        <p className="text-xs text-slate-400 mt-1">
                          {new Date(registration.registeredAt).toLocaleString()}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}

      {canViewAnalytics && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">Analytics</h2>
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/analytics">View source &amp; UTM breakdown</Link>
            </Button>
          </div>

          {analyticsError && <ErrorBanner message={analyticsError} />}

          {isAnalyticsLoading ? (
            <div className="grid gap-4 md:grid-cols-2">
              <Skeleton className="h-52" />
              <Skeleton className="h-52" />
            </div>
          ) : analytics ? (
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Top Performing Events</CardTitle>
                </CardHeader>
                <CardContent>
                  {analytics.topPerformingEvents.length === 0 ? (
                    <EmptyState title="No events yet" />
                  ) : (
                    <ol className="space-y-2">
                      {analytics.topPerformingEvents.map((item, index) => (
                        <li key={item.eventId} className="flex items-center justify-between gap-3 text-sm">
                          <span className="min-w-0 truncate text-slate-700">
                            <span className="mr-2 text-slate-400 tabular-nums">{index + 1}.</span>
                            <Link href={`/admin/events/${item.eventId}`} className="hover:underline">
                              {item.eventTitle}
                            </Link>
                          </span>
                          <span className="shrink-0 font-medium tabular-nums text-slate-900">
                            {item.registrationCount.toLocaleString("en-IN")}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Registrations by Campaign</CardTitle>
                </CardHeader>
                <CardContent>
                  {analytics.registrationsByCampaign.length === 0 ? (
                    <EmptyState title="No campaigns yet" description="Create a campaign to track UTM attribution." />
                  ) : (
                    <ul className="space-y-2">
                      {analytics.registrationsByCampaign.map((item) => (
                        <li key={item.campaignId} className="flex items-center justify-between gap-3 text-sm">
                          <span className="min-w-0 truncate text-slate-700">
                            {item.campaignName} <Badge variant="outline" className="ml-1 capitalize">{item.platform}</Badge>
                          </span>
                          <span className="shrink-0 font-medium tabular-nums text-slate-900">
                            {item.registrationCount.toLocaleString("en-IN")}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>

              <Card className="md:col-span-2">
                <CardHeader>
                  <CardTitle className="text-base">Registrations by Event</CardTitle>
                </CardHeader>
                <CardContent>
                  {analytics.registrationsByEvent.length === 0 ? (
                    <EmptyState title="No events yet" />
                  ) : (
                    <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                      {analytics.registrationsByEvent.map((item) => (
                        <li key={item.eventId} className="flex items-center justify-between gap-3 text-sm">
                          <span className="min-w-0 truncate text-slate-700">
                            <Link href={`/admin/events/${item.eventId}`} className="hover:underline">
                              {item.eventTitle}
                            </Link>{" "}
                            <Badge variant="secondary" className="ml-1 capitalize">{item.status}</Badge>
                          </span>
                          <span className="shrink-0 font-medium tabular-nums text-slate-900">
                            {item.registrationCount.toLocaleString("en-IN")}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
