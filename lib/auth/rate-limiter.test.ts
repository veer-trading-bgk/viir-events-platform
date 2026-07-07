import { describe, it, expect, vi, beforeEach } from "vitest";
import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { checkAndIncrementRateLimit } from "./rate-limiter";

function makeClient(attempts: number) {
  return {
    send: vi.fn().mockResolvedValue({ Attributes: { attempts } }),
  } as unknown as DynamoDBDocumentClient & { send: ReturnType<typeof vi.fn> };
}

describe("checkAndIncrementRateLimit", () => {
  it("allows the request when attempts are within the limit", async () => {
    const client = makeClient(3);
    const result = await checkAndIncrementRateLimit("login", "1.2.3.4", 900, 10, client, "TestTable");
    expect(result).toEqual({ allowed: true, attempts: 3 });
  });

  it("allows the request when attempts exactly equal the limit", async () => {
    const client = makeClient(10);
    const result = await checkAndIncrementRateLimit("login", "1.2.3.4", 900, 10, client, "TestTable");
    expect(result.allowed).toBe(true);
  });

  it("denies the request once attempts exceed the limit", async () => {
    const client = makeClient(11);
    const result = await checkAndIncrementRateLimit("login", "1.2.3.4", 900, 10, client, "TestTable");
    expect(result).toEqual({ allowed: false, attempts: 11 });
  });

  it("issues a single atomic UpdateCommand keyed by scope, identifier, and time bucket", async () => {
    const client = makeClient(1);
    await checkAndIncrementRateLimit("login", "1.2.3.4", 900, 10, client, "TestTable");

    expect(client.send).toHaveBeenCalledTimes(1);
    const command = client.send.mock.calls[0][0];
    expect(command.input.TableName).toBe("TestTable");
    expect(command.input.Key.PK).toMatch(/^RATELIMIT#login#1\.2\.3\.4#\d+$/);
    expect(command.input.UpdateExpression).toContain("if_not_exists(attempts, :zero) + :one");
  });
});
