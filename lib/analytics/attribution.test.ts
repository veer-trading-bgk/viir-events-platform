import { describe, it, expect } from "vitest";
import { extractUtmFromSearchParams, hasCampaignParams } from "./attribution";

describe("extractUtmFromSearchParams", () => {
  it("extracts all recognized utm/click-id params present in the URL", () => {
    const params = new URLSearchParams(
      "utm_source=facebook&utm_medium=cpc&utm_campaign=jul-2026&utm_term=trading&utm_content=ad1&fbclid=abc&gclid=def"
    );

    expect(extractUtmFromSearchParams(params)).toEqual({
      utmSource: "facebook",
      utmMedium: "cpc",
      utmCampaign: "jul-2026",
      utmTerm: "trading",
      utmContent: "ad1",
      fbclid: "abc",
      gclid: "def",
    });
  });

  it("omits fields that aren't present rather than including them as empty strings", () => {
    const params = new URLSearchParams("utm_source=google");
    const result = extractUtmFromSearchParams(params);
    expect(result).toEqual({ utmSource: "google" });
    expect(result).not.toHaveProperty("utmMedium");
  });

  it("returns an empty object for a URL with no campaign params (direct traffic)", () => {
    expect(extractUtmFromSearchParams(new URLSearchParams(""))).toEqual({});
  });

  it("ignores unrelated query params", () => {
    const params = new URLSearchParams("rid=abc123&event=free-webinar");
    expect(extractUtmFromSearchParams(params)).toEqual({});
  });
});

describe("hasCampaignParams", () => {
  it("returns true when any utm/click-id param is present", () => {
    expect(hasCampaignParams(new URLSearchParams("utm_source=facebook"))).toBe(true);
    expect(hasCampaignParams(new URLSearchParams("fbclid=abc"))).toBe(true);
    expect(hasCampaignParams(new URLSearchParams("gclid=abc"))).toBe(true);
  });

  it("returns false for a URL with no campaign params", () => {
    expect(hasCampaignParams(new URLSearchParams("rid=abc123"))).toBe(false);
    expect(hasCampaignParams(new URLSearchParams(""))).toBe(false);
  });
});
