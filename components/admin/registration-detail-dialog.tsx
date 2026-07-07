import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import type { Registration, UtmAttribution } from "@/types";

export function RegistrationDetailDialog({
  registration,
  onOpenChange,
}: {
  registration: Registration | null;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={registration !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Registration details</DialogTitle>
        </DialogHeader>
        {registration && (
          <dl className="space-y-3 text-sm">
            <Row label="Name" value={registration.name} />
            <Row label="Email" value={registration.email} />
            <Row label="Phone" value={registration.phone} />
            <Row label="City" value={registration.city ?? "—"} />
            <Row label="Status" value={<Badge className="capitalize">{registration.status.replace(/_/g, " ")}</Badge>} />
            <Row label="Registered at" value={new Date(registration.registeredAt).toLocaleString()} />
            {Object.keys(registration.customFieldResponses).length > 0 && (
              <Row
                label="Answers"
                value={
                  <ul className="list-disc pl-4">
                    {Object.entries(registration.customFieldResponses).map(([key, value]) => (
                      <li key={key}>
                        {key}: {String(value)}
                      </li>
                    ))}
                  </ul>
                }
              />
            )}
            {registration.utm && (
              <Row label="Last touch" value={<AttributionSummary utm={registration.utm} />} />
            )}
            {registration.firstTouchUtm && (
              <Row label="First touch" value={<AttributionSummary utm={registration.firstTouchUtm} />} />
            )}
          </dl>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-slate-900">{value}</dd>
    </div>
  );
}

/** Renders whichever UTM fields are actually present — direct traffic with no campaign
 *  parameters at all still has a non-null `EmbeddedUtmData` shell (all fields `null`), so this
 *  falls back to "Direct / no campaign" rather than rendering an empty list. */
function AttributionSummary({ utm }: { utm: UtmAttribution }) {
  const parts = [
    utm.utmSource && `source: ${utm.utmSource}`,
    utm.utmMedium && `medium: ${utm.utmMedium}`,
    utm.utmCampaign && `campaign: ${utm.utmCampaign}`,
  ].filter(Boolean);

  if (parts.length === 0) {
    return <span className="text-slate-400">Direct / no campaign</span>;
  }
  return <span>{parts.join(" · ")}</span>;
}
