/**
 * DynamoDB single-table constants — entity-type discriminators and every raw key prefix used
 * by `lib/db/keys.ts`. Centralized here (rather than inlined in the key-builder) so no magic
 * string for a prefix/partition exists in more than one place. See docs/DYNAMODB_SCHEMA.md for
 * the full design rationale behind every prefix below.
 *
 * `REGISTRATION_IDEMPOTENCY_SHADOW` / `KEY_PREFIX.IDEMPOTENCYKEY` were added in Milestone 3
 * (Event Engine & Registration APIs) — a critical gap discovered while implementing idempotent
 * registration: without a uniquely-keyed item to run a conditional write against, there is no
 * atomic way to guarantee two near-simultaneous requests carrying the same idempotency key
 * can't both succeed. See `lib/db/repositories/dynamodb-registration.repository.ts`.
 *
 * `SESSION` / `KEY_PREFIX.SESSION`, `ADMINSESSIONS`, and `RATELIMIT` were added in Milestone 4
 * (Authentication & Admin Foundation) — session storage and the login rate limiter are new
 * capabilities this milestone explicitly commissions, not present in the original entity list.
 * See docs/DYNAMODB_SCHEMA.md's Milestone 4 addendum.
 */

/** Written onto every item as `entityType` so a raw item can be safely identified during
 *  deserialization without relying solely on key shape. */
export const ENTITY_TYPE = {
  EVENT: "EVENT",
  EVENT_SPEAKER_LINK: "EVENT_SPEAKER_LINK",
  REGISTRATION: "REGISTRATION",
  REGISTRATION_EMAIL_SHADOW: "REGISTRATION_EMAIL_SHADOW",
  REGISTRATION_ID_SHADOW: "REGISTRATION_ID_SHADOW",
  REGISTRATION_IDEMPOTENCY_SHADOW: "REGISTRATION_IDEMPOTENCY_SHADOW",
  UTM_SOURCE_SHADOW: "UTM_SOURCE_SHADOW",
  SPEAKER: "SPEAKER",
  VENUE: "VENUE",
  CAMPAIGN: "CAMPAIGN",
  REMINDER: "REMINDER",
  ATTENDANCE: "ATTENDANCE",
  ADMIN_USER: "ADMIN_USER",
  SITE_SETTINGS: "SITE_SETTINGS",
  SESSION: "SESSION",
} as const;

export type EntityType = (typeof ENTITY_TYPE)[keyof typeof ENTITY_TYPE];

/** Prefixes used to build PK/SK and GSIxPK/GSIxSK values. Always `<PREFIX><value>` — never a
 *  bare value — so two different entity types can never collide on the same key even if their
 *  underlying values happen to overlap (e.g. an email used as both an admin's and a
 *  registrant's contact address). */
export const KEY_PREFIX = {
  EVENT: "EVENT#",
  EVENTSLUG: "EVENTSLUG#",
  EVENTSTATUS: "EVENTSTATUS#",
  SPEAKER: "SPEAKER#",
  VENUE: "VENUE#",
  CAMPAIGN: "CAMPAIGN#",
  ADMIN: "ADMIN#",
  ADMINEMAIL: "ADMINEMAIL#",
  REGISTRATION: "REGISTRATION#",
  REGISTRATIONEMAIL: "REGISTRATIONEMAIL#",
  REGISTRATIONID: "REGISTRATIONID#",
  IDEMPOTENCYKEY: "IDEMPOTENCYKEY#",
  UTMSOURCE: "UTMSOURCE#",
  PHONE: "PHONE#",
  REMINDER: "REMINDER#",
  REMINDERSTATUS: "REMINDERSTATUS#",
  ATTENDANCE: "ATTENDANCE#",
  SESSION: "SESSION#",
  ADMINSESSIONS: "ADMINSESSIONS#",
  RATELIMIT: "RATELIMIT#",
} as const;

/** Fixed partition keys for small, bounded reference-data collections (see
 *  DYNAMODB_SCHEMA.md's "directory pattern"). Safe only because these entities' item counts
 *  stay in the tens-to-low-thousands range for the foreseeable future of this business. */
export const DIRECTORY_PARTITION = {
  SPEAKERS: "SPEAKERS",
  VENUES: "VENUES",
  CAMPAIGNS: "CAMPAIGNS",
  ADMINS: "ADMINS",
} as const;

/** Fixed key for the one-row SiteSettings item. */
export const SINGLETON_KEY = {
  SETTINGS: "SETTINGS",
} as const;

/** Fixed sort-key sentinels used on "metadata"/"pointer" items where the SK doesn't need to
 *  encode any ordering information. */
export const SK_SENTINEL = {
  METADATA: "METADATA",
  POINTER: "POINTER",
} as const;

/** The actual DynamoDB GSI resource names, as they must be provisioned on the table (see
 *  DYNAMODB_SCHEMA.md §3.2-3.4). Referenced by `IndexName` in every repository query — never
 *  inlined as a string literal in a repository file. */
export const GSI_NAME = {
  GSI1: "GSI1",
  GSI2: "GSI2",
  GSI3: "GSI3",
} as const;
