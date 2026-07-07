/**
 * Encodes/decodes a DynamoDB `LastEvaluatedKey`/`ExclusiveStartKey` as an opaque string cursor,
 * so repository callers never see or depend on the raw DynamoDB key shape. Shared by every
 * repository that paginates, rather than reimplemented per file.
 */

export function encodeCursor(lastEvaluatedKey: Record<string, unknown> | undefined): string | undefined {
  if (!lastEvaluatedKey) return undefined;
  return Buffer.from(JSON.stringify(lastEvaluatedKey)).toString("base64url");
}

export function decodeCursor(cursor: string | undefined): Record<string, unknown> | undefined {
  if (!cursor) return undefined;
  return JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
}
