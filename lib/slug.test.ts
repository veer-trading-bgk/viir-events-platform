import { describe, it, expect } from "vitest";
import { slugify, generateUniqueSlug } from "./slug";

describe("slugify", () => {
  it("lowercases and hyphenates", () => {
    expect(slugify("Free Stock Market Webinar")).toBe("free-stock-market-webinar");
  });

  it("strips diacritics", () => {
    expect(slugify("Café Résumé")).toBe("cafe-resume");
  });

  it("strips punctuation", () => {
    expect(slugify("What's New? (July 2026!)")).toBe("whats-new-july-2026");
  });

  it("collapses repeated whitespace into one hyphen", () => {
    expect(slugify("  multiple   spaces  ")).toBe("multiple-spaces");
  });

  it("strips underscores rather than treating them as a separator", () => {
    // The character-whitelist step runs before separator-collapsing and doesn't allow `_`,
    // so "spaces_and" loses the underscore entirely rather than becoming "spaces-and".
    expect(slugify("spaces_and-dashes")).toBe("spacesand-dashes");
  });

  it("returns an empty string for input with no sluggable characters", () => {
    expect(slugify("!!!")).toBe("");
  });
});

describe("generateUniqueSlug", () => {
  it("returns the base slug when it isn't taken", async () => {
    const slug = await generateUniqueSlug("Free Webinar", () => false);
    expect(slug).toBe("free-webinar");
  });

  it("appends -2 when the base slug is taken once", async () => {
    const taken = new Set(["free-webinar"]);
    const slug = await generateUniqueSlug("Free Webinar", (candidate) => taken.has(candidate));
    expect(slug).toBe("free-webinar-2");
  });

  it("keeps incrementing until a free slug is found", async () => {
    const taken = new Set(["free-webinar", "free-webinar-2", "free-webinar-3"]);
    const slug = await generateUniqueSlug("Free Webinar", (candidate) => taken.has(candidate));
    expect(slug).toBe("free-webinar-4");
  });

  it("falls back to 'event' for a title with no sluggable characters", async () => {
    const slug = await generateUniqueSlug("!!!", () => false);
    expect(slug).toBe("event");
  });

  it("throws after exhausting maxAttempts", async () => {
    await expect(generateUniqueSlug("Busy", () => true, 3)).rejects.toThrow();
  });

  it("supports an async isTaken predicate (e.g. a database check)", async () => {
    const taken = new Set(["free-webinar"]);
    const asyncIsTaken = (candidate: string) => Promise.resolve(taken.has(candidate));
    const slug = await generateUniqueSlug("Free Webinar", asyncIsTaken);
    expect(slug).toBe("free-webinar-2");
  });
});
