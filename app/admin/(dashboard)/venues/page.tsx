"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/admin/empty-state";
import { ErrorBanner } from "@/components/admin/error-banner";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { VenueFormDialog } from "@/components/admin/venue-form-dialog";
import { useHasPermission } from "@/components/admin/admin-session-provider";
import { PERMISSION } from "@/lib/auth/permissions";
import { apiClient, ApiClientError } from "@/lib/admin-client/api-client";
import { useToast } from "@/hooks/use-toast";
import type { Venue } from "@/types";

export default function VenuesPage() {
  const { toast } = useToast();
  const canManage = useHasPermission(PERMISSION.MANAGE_EVENTS);

  const [venues, setVenues] = useState<Venue[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Venue | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Venue | null>(null);

  function load() {
    setIsLoading(true);
    apiClient
      .get<{ venues: Venue[] }>("/api/venues?limit=100")
      .then((result) => setVenues(result.data.venues))
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Failed to load venues"))
      .finally(() => setIsLoading(false));
  }

  useEffect(load, []);

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await apiClient.delete(`/api/venues/${deleteTarget.id}`);
      toast({ title: "Venue deleted" });
      load();
    } catch (err) {
      toast({
        title: "Could not delete venue",
        description: err instanceof ApiClientError ? err.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setDeleteTarget(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-slate-900">Venues</h1>
        {canManage && (
          <Button
            onClick={() => {
              setEditing(null);
              setIsFormOpen(true);
            }}
          >
            Add Venue
          </Button>
        )}
      </div>

      {error && <ErrorBanner message={error} />}

      {isLoading ? (
        <Skeleton className="h-40" />
      ) : venues.length === 0 ? (
        <EmptyState title="No venues yet" description="Add a venue to assign it to events." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Details</TableHead>
              {canManage && <TableHead className="text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {venues.map((venue) => (
              <TableRow key={venue.id}>
                <TableCell className="font-medium">{venue.name}</TableCell>
                <TableCell>
                  <Badge variant="outline" className="capitalize">
                    {venue.type}
                  </Badge>
                </TableCell>
                <TableCell className="text-slate-500">{venue.platform ?? venue.addressLine ?? "—"}</TableCell>
                {canManage && (
                  <TableCell className="text-right space-x-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditing(venue);
                        setIsFormOpen(true);
                      }}
                    >
                      Edit
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setDeleteTarget(venue)}>
                      Delete
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <VenueFormDialog open={isFormOpen} onOpenChange={setIsFormOpen} venue={editing} onSaved={load} />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete this venue?"
        description={`"${deleteTarget?.name}" will be permanently removed.`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
      />
    </div>
  );
}
