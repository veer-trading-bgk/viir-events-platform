import { describe, it, expect } from "vitest";
import { computeSeatsRemaining, toEventVenueDetails, buildEventDetail } from "./event-detail";
import { EVENT_STATUS } from "@/constants/event";
import type { Event, Speaker, Venue } from "@/types";

function makeEvent(overrides: Partial<Event> = {}): Event {
  return {
    id: "event-1",
    slug: "free-webinar",
    title: "Free Webinar",
    shortDescription: null,
    description: null,
    eventTypeKey: "webinar",
    seriesId: null,
    venueId: null,
    startsAt: "2026-08-01T06:00:00.000Z",
    endsAt: null,
    timezone: "Asia/Kolkata",
    capacity: null,
    registrationCount: 0,
    status: EVENT_STATUS.PUBLISHED,
    isFree: true,
    priceAmount: null,
    priceCurrency: null,
    registrationQuestions: [],
    heroImageUrl: null,
    metaTitle: null,
    metaDescription: null,
    createdByAdminId: null,
    createdAt: "2026-07-01T00:00:00.000Z",
    updatedAt: "2026-07-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeVenue(overrides: Partial<Venue> = {}): Venue {
  return {
    id: "venue-1",
    name: "Zoom Main Room",
    type: "online",
    platform: "Zoom",
    joinUrl: "https://zoom.us/j/123",
    addressLine: null,
    city: null,
    state: null,
    country: null,
    mapUrl: null,
    defaultCapacity: null,
    createdAt: "2026-07-01T00:00:00.000Z",
    updatedAt: "2026-07-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("computeSeatsRemaining", () => {
  it("returns null for unlimited capacity", () => {
    expect(computeSeatsRemaining(null, 42)).toBeNull();
  });

  it("returns capacity minus registrationCount", () => {
    expect(computeSeatsRemaining(100, 30)).toBe(70);
  });

  it("never goes negative even if registrationCount exceeds capacity", () => {
    expect(computeSeatsRemaining(10, 15)).toBe(0);
  });
});

describe("toEventVenueDetails", () => {
  it("picks only the public-safe display fields off a Venue", () => {
    const venue = makeVenue({ defaultCapacity: 500 });
    const details = toEventVenueDetails(venue);
    expect(details).toEqual({
      name: "Zoom Main Room",
      type: "online",
      platform: "Zoom",
      joinUrl: "https://zoom.us/j/123",
      addressLine: null,
      city: null,
      state: null,
      country: null,
      mapUrl: null,
    });
    expect(details).not.toHaveProperty("defaultCapacity");
    expect(details).not.toHaveProperty("id");
  });
});

describe("buildEventDetail", () => {
  it("composes event + venue + speakers into the public detail shape", () => {
    const event = makeEvent({ capacity: 50, registrationCount: 20 });
    const venue = makeVenue();
    const speakers: Speaker[] = [
      { id: "speaker-1", name: "Dr. Asha Rao", bio: null, credentials: [], photoUrl: null, socialLinks: {}, createdAt: "2026-07-01T00:00:00.000Z", updatedAt: "2026-07-01T00:00:00.000Z" },
    ];

    const detail = buildEventDetail(event, venue, speakers);

    expect(detail.seatsRemaining).toBe(30);
    expect(detail.venue?.name).toBe("Zoom Main Room");
    expect(detail.speakers).toBe(speakers);
    expect(detail.id).toBe("event-1");
  });

  it("returns a null venue when the event has none", () => {
    const detail = buildEventDetail(makeEvent(), null, []);
    expect(detail.venue).toBeNull();
    expect(detail.speakers).toEqual([]);
  });
});
