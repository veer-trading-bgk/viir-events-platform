import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { getDynamoDBClient } from "@/lib/db/client";
import { getTableName } from "@/lib/db/table";
import { Keys } from "@/lib/db/keys";

export interface RateLimitResult {
  allowed: boolean;
  attempts: number;
}

/** Shared shape for injecting this function into a service's constructor (see
 *  `AuthService`/`RegistrationService`) so unit tests never make a real DynamoDB call. */
export type RateLimiter = (
  scope: string,
  identifier: string,
  windowSeconds: number,
  maxAttempts: number
) => Promise<RateLimitResult>;

/**
 * Fixed-window rate limiter backed by the same DynamoDB table as everything else (no separate
 * Redis/Upstash infrastructure to provision). Each window is identified by a time-bucket baked
 * directly into the item's key (`Keys.rateLimitCounter`), so every window is a brand-new item —
 * incrementing it is a single atomic `ADD`-equivalent (`if_not_exists(...) + :one`) with no
 * read-modify-write race, and no explicit reset logic is needed since an expired window simply
 * never gets read again (its TTL attribute lets DynamoDB clean it up on its own).
 */
export async function checkAndIncrementRateLimit(
  scope: string,
  identifier: string,
  windowSeconds: number,
  maxAttempts: number,
  client: DynamoDBDocumentClient = getDynamoDBClient(),
  tableName: string = getTableName()
): Promise<RateLimitResult> {
  const bucket = Math.floor(Date.now() / 1000 / windowSeconds);
  const key = Keys.rateLimitCounter(scope, identifier, bucket);
  const ttl = (bucket + 2) * windowSeconds; // expires a couple of windows after this one closes

  const result = await client.send(
    new UpdateCommand({
      TableName: tableName,
      Key: key,
      UpdateExpression: "SET attempts = if_not_exists(attempts, :zero) + :one, #ttl = if_not_exists(#ttl, :ttl)",
      ExpressionAttributeNames: { "#ttl": "ttl" },
      ExpressionAttributeValues: { ":zero": 0, ":one": 1, ":ttl": ttl },
      ReturnValues: "UPDATED_NEW",
    })
  );

  const attempts = (result.Attributes?.attempts as number | undefined) ?? 1;
  return { allowed: attempts <= maxAttempts, attempts };
}
