import { Badge } from "@/components/ui/badge";
import type { EventStatus } from "@/constants/event";

const VARIANTS: Record<EventStatus, "default" | "secondary" | "destructive" | "outline"> = {
  draft: "outline",
  published: "default",
  cancelled: "destructive",
  completed: "secondary",
};

export function EventStatusBadge({ status }: { status: EventStatus }) {
  return (
    <Badge variant={VARIANTS[status]} className="capitalize">
      {status}
    </Badge>
  );
}
