import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { buildCapiUserData, normalizePhoneForCapi, sendMetaCapiEvent } from "./meta-capi-server";

describe("normalizePhoneForCapi", () => {
  it("adds the 91 country code to a 10-digit number", () => {
    expect(normalizePhoneForCapi("9876543210")).toBe("919876543210");
  });

  it("leaves an already-prefixed 12-digit number unchanged", () => {
    expect(normalizePhoneForCapi("919876543210")).toBe("919876543210");
  });

  it("strips non-digit characters before normalizing", () => {
    expect(normalizePhoneForCapi("+91 98765-43210")).toBe("919876543210");
  });
});

describe("buildCapiUserData", () => {
  it("hashes PII fields (phone, email, city, name) with SHA-256", () => {
    const userData = buildCapiUserData({ phone: "9876543210", email: "Priya@Example.com", city: "Mumbai", name: "Priya Sharma" });
    expect(userData.ph).toMatch(/^[0-9a-f]{64}$/);
    expect(userData.em).toMatch(/^[0-9a-f]{64}$/);
    expect(userData.ct).toMatch(/^[0-9a-f]{64}$/);
    expect(userData.fn).toMatch(/^[0-9a-f]{64}$/);
    expect(userData.ln).toMatch(/^[0-9a-f]{64}$/);
  });

  it("hashes email case-insensitively so the same address always hashes the same", () => {
    const a = buildCapiUserData({ email: "Priya@Example.com" });
    const b = buildCapiUserData({ email: "priya@example.com" });
    expect(a.em).toBe(b.em);
  });

  it("passes fbp/fbc/IP/user agent through unhashed — Meta requires these as plain text", () => {
    const userData = buildCapiUserData({ fbp: "fb.1.111", fbc: "fb.1.222", clientIp: "1.2.3.4", clientUserAgent: "Mozilla/5.0" });
    expect(userData.fbp).toBe("fb.1.111");
    expect(userData.fbc).toBe("fb.1.222");
    expect(userData.client_ip_address).toBe("1.2.3.4");
    expect(userData.client_user_agent).toBe("Mozilla/5.0");
  });

  it("omits fields that weren't provided rather than sending empty strings", () => {
    const userData = buildCapiUserData({ phone: "9876543210" });
    expect(userData).not.toHaveProperty("em");
    expect(userData).not.toHaveProperty("ct");
    expect(userData).not.toHaveProperty("fn");
  });
});

describe("sendMetaCapiEvent", () => {
  const baseInput = {
    eventName: "CompleteRegistration" as const,
    eventId: "reg-123",
    userData: { phone: "9876543210" },
    sourceUrl: "https://viirtrading.com/e/free-webinar",
  };

  beforeEach(() => {
    vi.stubEnv("META_ACCESS_TOKEN", "test-token");
    vi.stubEnv("META_PIXEL_ID", "123456");
    vi.stubEnv("META_TEST_EVENT_CODE", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("skips sending and returns not_configured when no access token is set", async () => {
    vi.stubEnv("META_ACCESS_TOKEN", "");
    const fetchSpy = vi.spyOn(global, "fetch");

    const result = await sendMetaCapiEvent(baseInput);

    expect(result).toEqual({ success: false, skipped: "not_configured" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("sends the event with the given eventId for deduplication and reports success", async () => {
    const fetchSpy = vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ events_received: 1 }), { status: 200 })
    );

    const result = await sendMetaCapiEvent(baseInput);

    expect(result).toEqual({ success: true });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(String(url)).toContain("123456/events");
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body.data[0].event_id).toBe("reg-123");
    expect(body.data[0].event_name).toBe("CompleteRegistration");
  });

  it("retries on a 500 and succeeds once the retry returns 200", async () => {
    const fetchSpy = vi
      .spyOn(global, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 500 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ events_received: 1 }), { status: 200 }));

    const result = await sendMetaCapiEvent(baseInput);

    expect(result).toEqual({ success: true });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("does not retry a 400 — a validation error will not succeed on retry", async () => {
    const fetchSpy = vi
      .spyOn(global, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ error: { message: "Invalid parameter" } }), { status: 400 }));

    const result = await sendMetaCapiEvent(baseInput);

    expect(result.success).toBe(false);
    expect(result.error).toBe("Invalid parameter");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("reports failure without throwing when every retry attempt errors", async () => {
    vi.spyOn(global, "fetch").mockRejectedValue(new Error("network down"));

    const result = await sendMetaCapiEvent(baseInput);

    expect(result.success).toBe(false);
    expect(result.error).toBe("network down");
  });
});
