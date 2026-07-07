import type { EventRepository, RegistrationRepository } from "@/lib/db/repositories";
import { EVENT_STATUS, EVENT_STATUS_VALUES, type EventStatus } from "@/constants/event";
import { REGISTRATION_STATUS } from "@/constants/registration";
import type { EventSummary } from "@/types";

export interface RecentRegistration {
  registrationId: string;
  eventId: string;
  eventTitle: string;
  name: string;
  email: string;
  status: (typeof REGISTRATION_STATUS)[keyof typeof REGISTRATION_STATUS];
  registeredAt: string;
}

export interface DashboardSummary {
  totalEvents: number;
  upcomingEvents: number;
  /** Sum of each event's `registrationCount` across every status — an existing, already-
   *  maintained field (see docs/DYNAMODB_SCHEMA.md's atomic-increment design in Milestone 3),
   *  not a new counter. */
  totalRegistrations: number;
  eventStatusSummary: Record<EventStatus, number>;
  recentRegistrations: RecentRegistration[];
}

const RECENT_EVENT_CANDIDATES = 5;
const RECENT_REGISTRATIONS_PER_EVENT = 5;
const RECENT_REGISTRATIONS_TOTAL = 10;

/**
 * Powers the Dashboard home screen. Deliberately NOT an analytics service (out of this
 * milestone's scope) — every number here comes from composing existing, already-implemented,
 * zero-scan repository queries (one `Query` per event status, plus a small, bounded number of
 * per-event registration queries for the "recent registrations" widget) rather than a new
 * access pattern or a scan.
 */
export class DashboardService {
  constructor(
    private readonly eventRepository: EventRepository,
    private readonly registrationRepository: RegistrationRepository
  ) {}

  async getSummary(): Promise<DashboardSummary> {
    const statuses = EVENT_STATUS_VALUES as EventStatus[];
    const pages = await Promise.all(statuses.map((status) => this.eventRepository.listByStatus(status, { limit: 100 })));

    const eventStatusSummary = {} as Record<EventStatus, number>;
    const allEvents: EventSummary[] = [];
    let totalEvents = 0;
    let totalRegistrations = 0;

    statuses.forEach((status, index) => {
      const items = pages[index].items;
      eventStatusSummary[status] = items.length;
      totalEvents += items.length;
      totalRegistrations += items.reduce((sum, event) => sum + event.registrationCount, 0);
      allEvents.push(...items);
    });

    const now = Date.now();
    const upcomingEvents = allEvents.filter(
      (event) => event.status === EVENT_STATUS.PUBLISHED && new Date(event.startsAt).getTime() > now
    ).length;

    const recentRegistrations = await this.getRecentRegistrations(allEvents);

    return { totalEvents, upcomingEvents, totalRegistrations, eventStatusSummary, recentRegistrations };
  }

  private async getRecentRegistrations(allEvents: EventSummary[]): Promise<RecentRegistration[]> {
    const candidateEvents = allEvents
      .filter((event) => event.status === EVENT_STATUS.PUBLISHED || event.status === EVENT_STATUS.COMPLETED)
      .sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime())
      .slice(0, RECENT_EVENT_CANDIDATES);

    const registrationPages = await Promise.all(
      candidateEvents.map((event) =>
        this.registrationRepository.listByEvent(event.id, { limit: RECENT_REGISTRATIONS_PER_EVENT })
      )
    );

    const recent: RecentRegistration[] = [];
    candidateEvents.forEach((event, index) => {
      for (const registration of registrationPages[index].items) {
        recent.push({
          registrationId: registration.id,
          eventId: event.id,
          eventTitle: event.title,
          name: registration.name,
          email: registration.email,
          status: registration.status,
          registeredAt: registration.registeredAt,
        });
      }
    });

    return recent
      .sort((a, b) => new Date(b.registeredAt).getTime() - new Date(a.registeredAt).getTime())
      .slice(0, RECENT_REGISTRATIONS_TOTAL);
  }
}
