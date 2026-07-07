import { describe, it, expect } from "vitest";
import { buildEventIcs, buildGoogleCalendarUrl } from "./calendar";

const baseInput = {
  uid: "reg-123@viirtrading.com",
  title: "Free Webinar",
  description: "Join us for a live session.",
  location: "Zoom",
  startsAt: "2026-08-01T06:00:00.000Z",
  endsAt: "2026-08-01T07:30:00.000Z" as string | null,
};

describe("buildEventIcs", () => {
  it("produces a well-formed VCALENDAR/VEVENT with CRLF line endings", () => {
    const ics = buildEventIcs(baseInput);
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("BEGIN:VEVENT\r\n");
    expect(ics).toContain("DTSTART:20260801T060000Z");
    expect(ics).toContain("DTEND:20260801T073000Z");
    expect(ics).toContain("SUMMARY:Free Webinar");
    expect(ics.trim().endsWith("END:VCALENDAR")).toBe(true);
  });

  it("defaults the end time to start + 1 hour when endsAt is null", () => {
    const ics = buildEventIcs({ ...baseInput, endsAt: null });
    expect(ics).toContain("DTSTART:20260801T060000Z");
    expect(ics).toContain("DTEND:20260801T070000Z");
  });

  it("escapes commas, semicolons, and newlines in free-text fields", () => {
    const ics = buildEventIcs({
      ...baseInput,
      title: "Webinar; Part 1, Basics",
      description: "Line one\nLine two",
    });
    expect(ics).toContain("SUMMARY:Webinar\\; Part 1\\, Basics");
    expect(ics).toContain("DESCRIPTION:Line one\\nLine two");
  });

  it("includes a URL line only when a join/detail URL is provided", () => {
    const withoutUrl = buildEventIcs(baseInput);
    expect(withoutUrl).not.toContain("URL:");

    const withUrl = buildEventIcs({ ...baseInput, url: "https://viirtrading.com/e/free-webinar" });
    expect(withUrl).toContain("URL:https://viirtrading.com/e/free-webinar");
  });
});

describe("buildGoogleCalendarUrl", () => {
  it("builds a calendar.google.com render URL with UTC basic-format dates", () => {
    const url = buildGoogleCalendarUrl(baseInput);
    const parsed = new URL(url);
    expect(parsed.hostname).toBe("calendar.google.com");
    expect(parsed.searchParams.get("action")).toBe("TEMPLATE");
    expect(parsed.searchParams.get("text")).toBe("Free Webinar");
    expect(parsed.searchParams.get("dates")).toBe("20260801T060000Z/20260801T073000Z");
  });

  it("defaults the end time to start + 1 hour when endsAt is null", () => {
    const url = buildGoogleCalendarUrl({ ...baseInput, endsAt: null });
    const parsed = new URL(url);
    expect(parsed.searchParams.get("dates")).toBe("20260801T060000Z/20260801T070000Z");
  });
});
