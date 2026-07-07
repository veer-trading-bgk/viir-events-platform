import { describe, it, expect } from "vitest";
import { hashPassword, verifyPassword, getDummyHash } from "./password";

describe("hashPassword / verifyPassword", () => {
  it("verifies a correct password against its own hash", async () => {
    const hash = await hashPassword("correct-horse-battery-staple");
    expect(await verifyPassword("correct-horse-battery-staple", hash)).toBe(true);
  });

  it("rejects an incorrect password", async () => {
    const hash = await hashPassword("correct-horse-battery-staple");
    expect(await verifyPassword("wrong-password", hash)).toBe(false);
  });

  it("produces a different hash each time (random salt)", async () => {
    const hash1 = await hashPassword("same-password");
    const hash2 = await hashPassword("same-password");
    expect(hash1).not.toBe(hash2);
  });

  it("still verifies correctly across two independently-salted hashes", async () => {
    const hash1 = await hashPassword("same-password");
    const hash2 = await hashPassword("same-password");
    expect(await verifyPassword("same-password", hash1)).toBe(true);
    expect(await verifyPassword("same-password", hash2)).toBe(true);
  });

  it("rejects a malformed stored hash instead of throwing", async () => {
    expect(await verifyPassword("anything", "not-a-real-hash")).toBe(false);
  });

  it("rejects an empty stored hash", async () => {
    expect(await verifyPassword("anything", "")).toBe(false);
  });
});

describe("getDummyHash", () => {
  it("returns a stable, valid-format hash usable by verifyPassword", async () => {
    const dummy = await getDummyHash();
    expect(dummy.startsWith("scrypt$")).toBe(true);
    // Verifying against it should just resolve false (no throw), never matching a real password.
    expect(await verifyPassword("whatever", dummy)).toBe(false);
  });

  it("returns the same value on repeated calls within a process", async () => {
    const first = await getDummyHash();
    const second = await getDummyHash();
    expect(first).toBe(second);
  });
});
