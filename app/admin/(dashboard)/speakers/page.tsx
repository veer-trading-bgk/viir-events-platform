"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/admin/empty-state";
import { ErrorBanner } from "@/components/admin/error-banner";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { SpeakerFormDialog } from "@/components/admin/speaker-form-dialog";
import { useHasPermission } from "@/components/admin/admin-session-provider";
import { PERMISSION } from "@/lib/auth/permissions";
import { apiClient, ApiClientError } from "@/lib/admin-client/api-client";
import { useToast } from "@/hooks/use-toast";
import type { Speaker } from "@/types";

export default function SpeakersPage() {
  const { toast } = useToast();
  const canManage = useHasPermission(PERMISSION.MANAGE_EVENTS);

  const [speakers, setSpeakers] = useState<Speaker[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Speaker | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Speaker | null>(null);

  function load() {
    setIsLoading(true);
    apiClient
      .get<{ speakers: Speaker[] }>("/api/speakers?limit=100")
      .then((result) => setSpeakers(result.data.speakers))
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Failed to load speakers"))
      .finally(() => setIsLoading(false));
  }

  useEffect(load, []);

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await apiClient.delete(`/api/speakers/${deleteTarget.id}`);
      toast({ title: "Speaker deleted" });
      load();
    } catch (err) {
      toast({
        title: "Could not delete speaker",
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
        <h1 className="text-2xl font-semibold text-slate-900">Speakers</h1>
        {canManage && (
          <Button
            onClick={() => {
              setEditing(null);
              setIsFormOpen(true);
            }}
          >
            Add Speaker
          </Button>
        )}
      </div>

      {error && <ErrorBanner message={error} />}

      {isLoading ? (
        <Skeleton className="h-40" />
      ) : speakers.length === 0 ? (
        <EmptyState title="No speakers yet" description="Add a speaker to assign them to events." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Bio</TableHead>
              {canManage && <TableHead className="text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {speakers.map((speaker) => (
              <TableRow key={speaker.id}>
                <TableCell className="font-medium">{speaker.name}</TableCell>
                <TableCell className="text-slate-500 max-w-md truncate">{speaker.bio ?? "—"}</TableCell>
                {canManage && (
                  <TableCell className="text-right space-x-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditing(speaker);
                        setIsFormOpen(true);
                      }}
                    >
                      Edit
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setDeleteTarget(speaker)}>
                      Delete
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <SpeakerFormDialog open={isFormOpen} onOpenChange={setIsFormOpen} speaker={editing} onSaved={load} />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete this speaker?"
        description={`"${deleteTarget?.name}" will be permanently removed. This does not affect events they're already assigned to.`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
      />
    </div>
  );
}
