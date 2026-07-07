import type { CampaignRepository, EventRepository, RegistrationRepository } from "@/lib/db/repositories";
import { EVENT_STATUS_VALUES, type EventStatus } from "@/constants/event";
import type { Campaign, Registration } from "@/types";

export interface EventRegistrationCount {
  eventId: string;
  eventTitle: string;
  status: EventStatus;
  registrationCount: number;
}

export interface CampaignRegistrationCount {
  campaignId: string;
  campaignName: string;
  platform: Campaign["platform"];
  registrationCount: number;
}

export interface AnalyticsOverview {
  registrationsByEvent: EventRegistrationCount[];
  topPerformingEvents: EventRegistrationCount[];
  registrationsByCampaign: CampaignRegistrationCount[];
}

export interface SourceBreakdownEntry {
  source: string;
  count: number;
}

export interface UtmBreakdownEntry {
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  count: number;
}

export interface ConversionTrendPoint {
  /** `YYYY-MM-DD`, UTC — a per-event breakdown, not timezone-localized to the event's own
   *  `timezone` field; see docs/ANALYTICS.md's Attribution model section. */
  date: string;
  count: number;
}

export interface EventAttributionBreakdown {
  eventId: string;
  totalRegistrations: number;
  bySource: SourceBreakdownEntry[];
  utmBreakdown: UtmBreakdownEntry[];
  conversionTrend: ConversionTrendPoint[];
}

const DIRECT_SOURCE_LABEL = "direct";
const NONE_LABEL = "none";
const TOP_EVENTS_LIMIT = 5;
const PAGE_SIZE = 100;

/**
 * Powers Milestone 7's Admin Analytics cards. Every method here composes existing, already-
 * implemented, zero-scan repository reads — the same reads `DashboardService` (Milestone 5) and
 * `CampaignService.getAttribution` (Milestone 5) already use — rather than adding a new access
 * pattern or GSI:
 *
 *  - "Registrations by Event" / "Top Performing Events": the same `listByStatus` query and
 *    `registrationCount` counter every event already maintains (Milestone 3's atomic increment).
 *  - "Registrations by Campaign": Campaign is bounded "directory" reference data (like
 *    Speaker/Venue — see docs/DYNAMODB_SCHEMA.md), so listing every campaign and then paginating
 *    each one's GSI2 registrations to completion is a small, bounded fan-out, not a scan.
 *  - "Registrations by Source" / "UTM Breakdown" / "Conversion Trend": deliberately scoped to
 *    ONE event at a time (`getEventAttributionBreakdown`), fully paginating that event's own
 *    registrations (bounded — "thousands, not millions" per event, the same assumption the CSV
 *    export already relies on) and aggregating in memory. A true cross-event version of these
 *    three would mean paginating every registration for every event on every dashboard load,
 *    which is exactly the kind of scan-equivalent cost this platform's zero-scan design has
 *    avoided since Milestone 2 — see docs/ANALYTICS.md's "Attribution model" section for why
 *    these three are per-event rather than platform-wide.
 */
export class AnalyticsService {
  constructor(
    private readonly eventRepository: EventRepository,
    private readonly registrationRepository: RegistrationRepository,
    private readonly campaignRepository: CampaignRepository
  ) {}

  async getOverview(): Promise<AnalyticsOverview> {
    const registrationsByEvent = await this.getRegistrationsByEvent();
    const topPerformingEvents = [...registrationsByEvent]
      .sort((a, b) => b.registrationCount - a.registrationCount)
      .slice(0, TOP_EVENTS_LIMIT);
    const registrationsByCampaign = await this.getRegistrationsByCampaign();

    return { registrationsByEvent, topPerformingEvents, registrationsByCampaign };
  }

  private async getRegistrationsByEvent(): Promise<EventRegistrationCount[]> {
    const statuses = EVENT_STATUS_VALUES as EventStatus[];
    const pages = await Promise.all(statuses.map((status) => this.eventRepository.listByStatus(status, { limit: PAGE_SIZE })));

    const registrationsByEvent: EventRegistrationCount[] = [];
    pages.forEach((page, index) => {
      for (const event of page.items) {
        registrationsByEvent.push({
          eventId: event.id,
          eventTitle: event.title,
          status: statuses[index],
          registrationCount: event.registrationCount,
        });
      }
    });
    return registrationsByEvent;
  }

  private async getRegistrationsByCampaign(): Promise<CampaignRegistrationCount[]> {
    const campaigns = await this.listAllCampaigns();
    const withCounts = await Promise.all(
      campaigns.map(async (campaign) => ({
        campaignId: campaign.id,
        campaignName: campaign.name,
        platform: campaign.platform,
        registrationCount: await this.countRegistrationsForCampaign(campaign.id),
      }))
    );
    return withCounts.sort((a, b) => b.registrationCount - a.registrationCount);
  }

  private async listAllCampaigns(): Promise<Campaign[]> {
    const campaigns: Campaign[] = [];
    let cursor: string | undefined;
    do {
      const page = await this.campaignRepository.list({ cursor, limit: PAGE_SIZE });
      campaigns.push(...page.items);
      cursor = page.nextCursor;
    } while (cursor);
    return campaigns;
  }

  private async countRegistrationsForCampaign(campaignId: string): Promise<number> {
    let count = 0;
    let cursor: string | undefined;
    do {
      const page = await this.registrationRepository.listByCampaign(campaignId, { cursor, limit: PAGE_SIZE });
      count += page.items.length;
      cursor = page.nextCursor;
    } while (cursor);
    return count;
  }

  async getEventAttributionBreakdown(eventId: string): Promise<EventAttributionBreakdown> {
    const registrations = await this.listAllRegistrationsForEvent(eventId);

    const bySourceMap = new Map<string, number>();
    const utmMap = new Map<string, UtmBreakdownEntry>();
    const trendMap = new Map<string, number>();

    for (const registration of registrations) {
      const source = registration.utm?.utmSource || DIRECT_SOURCE_LABEL;
      bySourceMap.set(source, (bySourceMap.get(source) ?? 0) + 1);

      const utmSource = registration.utm?.utmSource || DIRECT_SOURCE_LABEL;
      const utmMedium = registration.utm?.utmMedium || NONE_LABEL;
      const utmCampaign = registration.utm?.utmCampaign || NONE_LABEL;
      const utmKey = `${utmSource}|${utmMedium}|${utmCampaign}`;
      const existing = utmMap.get(utmKey);
      if (existing) existing.count += 1;
      else utmMap.set(utmKey, { utmSource, utmMedium, utmCampaign, count: 1 });

      const day = registration.registeredAt.slice(0, 10);
      trendMap.set(day, (trendMap.get(day) ?? 0) + 1);
    }

    return {
      eventId,
      totalRegistrations: registrations.length,
      bySource: [...bySourceMap.entries()]
        .map(([source, count]) => ({ source, count }))
        .sort((a, b) => b.count - a.count),
      utmBreakdown: [...utmMap.values()].sort((a, b) => b.count - a.count),
      conversionTrend: [...trendMap.entries()]
        .map(([date, count]) => ({ date, count }))
        .sort((a, b) => a.date.localeCompare(b.date)),
    };
  }

  private async listAllRegistrationsForEvent(eventId: string): Promise<Registration[]> {
    const registrations: Registration[] = [];
    let cursor: string | undefined;
    do {
      const page = await this.registrationRepository.listByEvent(eventId, { cursor, limit: PAGE_SIZE });
      registrations.push(...page.items);
      cursor = page.nextCursor;
    } while (cursor);
    return registrations;
  }
}
