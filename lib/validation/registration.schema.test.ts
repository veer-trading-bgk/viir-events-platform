import { describe, it, expect } from "vitest";
import { createRegistrationSchema } from "./registration.schema";

const validInput = {
  eventId: "3f1c2b40-1a2b-4c3d-9e8f-a1b2c3d4e5f6",
  idempotencyKey: "idem_abcdefghij",
  name: "Priya Sharma",
  email: "priya@example.com",
  phone: "9876543210",
  city: "Mumbai",
};

describe("createRegistrationSchema", () => {
  it("accepts a valid, minimal registration", () => {
    const result = createRegistrationSchema.safeParse(validInput);
    expect(result.success).toBe(true);
  });

  it("accepts optional answers, utm, and campaignId", () => {
    const result = createRegistrationSchema.safeParse({
      ...validInput,
      answers: { hasDemat: true },
      utm: { utmSource: "facebook", utmCampaign: "jul-2026-webinar" },
      campaignId: "c1a0f000-0000-4000-8000-000000000000",
    });
    expect(result.success).toBe(true);
  });

  it("rejects a phone number that isn't exactly 10 digits", () => {
    const result = createRegistrationSchema.safeParse({ ...validInput, phone: "12345" });
    expect(result.success).toBe(false);
  });

  it("rejects a name containing digits", () => {
    const result = createRegistrationSchema.safeParse({ ...validInput, name: "Priya123" });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid email", () => {
    const result = createRegistrationSchema.safeParse({ ...validInput, email: "not-an-email" });
    expect(result.success).toBe(false);
  });

  it("rejects a non-uuid eventId", () => {
    const result = createRegistrationSchema.safeParse({ ...validInput, eventId: "not-a-uuid" });
    expect(result.success).toBe(false);
  });

  it("rejects an idempotencyKey shorter than 10 characters", () => {
    const result = createRegistrationSchema.safeParse({ ...validInput, idempotencyKey: "short" });
    expect(result.success).toBe(false);
  });

  it("allows city to be omitted (optional)", () => {
    const { city: _city, ...withoutCity } = validInput;
    const result = createRegistrationSchema.safeParse(withoutCity);
    expect(result.success).toBe(true);
  });
});
