/**
 * Shared primitive types used across every entity and API payload.
 */

/** UUID string. Kept as a distinct alias (rather than a bare `string`) so entity
 *  relationships read clearly in signatures, e.g. `eventId: ID`. */
export type ID = string;

/** ISO 8601 timestamp string, as returned by every API response (see API_SPEC.md). */
export type ISODateString = string;

export interface Timestamps {
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface PaginationParams {
  page?: number;
  limit?: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
}

/**
 * DynamoDB-native pagination. Query results are paged by an opaque cursor (DynamoDB's
 * `LastEvaluatedKey`, encoded as a string), not an offset — there is no cheap way to compute a
 * global "total" count the way `PaginationMeta` above assumes.
 *
 * `PaginationParams`/`PaginationMeta` above describe the page/limit/total convention
 * `docs/API_SPEC.md` was originally drafted against. Resolved in Milestone 3 (Event Engine &
 * Registration APIs): list endpoints backed by a DynamoDB query (`GET /api/events`) return
 * `CursorMeta` instead — `docs/API_SPEC.md`'s pagination convention is corrected to match.
 */
export interface CursorPaginationParams {
  cursor?: string;
  limit?: number;
}

export interface CursorPaginationResult<T> {
  items: T[];
  nextCursor?: string;
}

export interface CursorMeta {
  nextCursor?: string;
}

export interface ApiErrorShape {
  code: string;
  message: string;
}

/** Matches the response envelope defined in API_SPEC.md's Conventions section. `meta` is
 *  `CursorMeta` for DynamoDB-query-backed list endpoints (see the note on `CursorPaginationParams`
 *  above) — `PaginationMeta` is retained for any future endpoint that isn't a direct DynamoDB
 *  query (e.g. one backed by a maintained counter that can cheaply report a `total`). */
export interface ApiResponse<T> {
  data: T | null;
  error: ApiErrorShape | null;
  meta?: PaginationMeta | CursorMeta;
}
