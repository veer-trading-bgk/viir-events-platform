import { KEY_PREFIX, DIRECTORY_PARTITION, SINGLETON_KEY, SK_SENTINEL } from "@/constants/db";

/**
 * Single source of truth for every PK / SK / GSI1PK / GSI1SK / GSI2PK / GSI2SK / GSI3PK /
 * GSI3SK value the table uses. Nothing outside this file should ever concatenate a key prefix
 * by hand — see docs/DYNAMODB_SCHEMA.md for the full rationale behind each pattern below.
 *
 * Normalizes `email`/`phone` to lowercase/trimmed form before use as a key value, since
 * DynamoDB key comparisons are exact-match/case-sensitive and a lookup must use the same
 * normalization the write path used.
 */

export interface PrimaryKey {
  PK: string;
  SK: string;
}

interface PartitionOnly {
  PK: string;
}

interface Gsi1Key {
  GSI1PK: string;
  GSI1SK: string;
}

interface Gsi2Key {
  GSI2PK: string;
  GSI2SK: string;
}

interface Gsi3Key {
  GSI3PK: string;
  GSI3SK: string;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export const Keys = {
  // ── Event: dedicated partition per event. Registrations, reminders, attendance, and
  //    speaker links for that event are colocated in the SAME partition (see the four
  //    functions immediately below) so "list the children of this event" never needs a GSI.
  event(eventId: string): PrimaryKey {
    return { PK: `${KEY_PREFIX.EVENT}${eventId}`, SK: SK_SENTINEL.METADATA };
  },

  eventSpeakerLink(eventId: string, speakerId: string): PrimaryKey {
    return { PK: `${KEY_PREFIX.EVENT}${eventId}`, SK: `${KEY_PREFIX.SPEAKER}${speakerId}` };
  },
  eventSpeakerLinksCollection(eventId: string): PartitionOnly & { skPrefix: string } {
    return { PK: `${KEY_PREFIX.EVENT}${eventId}`, skPrefix: KEY_PREFIX.SPEAKER };
  },

  registration(eventId: string, registeredAt: string, registrationId: string): PrimaryKey {
    return {
      PK: `${KEY_PREFIX.EVENT}${eventId}`,
      SK: `${KEY_PREFIX.REGISTRATION}${registeredAt}#${registrationId}`,
    };
  },
  registrationsCollection(eventId: string): PartitionOnly & { skPrefix: string } {
    return { PK: `${KEY_PREFIX.EVENT}${eventId}`, skPrefix: KEY_PREFIX.REGISTRATION };
  },

  reminder(eventId: string, sendAt: string, reminderId: string): PrimaryKey {
    return {
      PK: `${KEY_PREFIX.EVENT}${eventId}`,
      SK: `${KEY_PREFIX.REMINDER}${sendAt}#${reminderId}`,
    };
  },
  remindersCollection(eventId: string): PartitionOnly & { skPrefix: string } {
    return { PK: `${KEY_PREFIX.EVENT}${eventId}`, skPrefix: KEY_PREFIX.REMINDER };
  },

  attendance(eventId: string, registrationId: string): PrimaryKey {
    return { PK: `${KEY_PREFIX.EVENT}${eventId}`, SK: `${KEY_PREFIX.ATTENDANCE}${registrationId}` };
  },
  attendanceCollection(eventId: string): PartitionOnly & { skPrefix: string } {
    return { PK: `${KEY_PREFIX.EVENT}${eventId}`, skPrefix: KEY_PREFIX.ATTENDANCE };
  },

  // ── Bounded reference data: every item of this type shares one small partition (the
  //    "directory" pattern — see docs/DYNAMODB_SCHEMA.md). Safe because these entities stay in
  //    the tens-to-low-thousands range; not appropriate for high-volume entities like
  //    Registration, which is why Event/Registration/Reminder/Attendance use their own
  //    per-event partitions instead.
  speaker(speakerId: string): PrimaryKey {
    return { PK: DIRECTORY_PARTITION.SPEAKERS, SK: `${KEY_PREFIX.SPEAKER}${speakerId}` };
  },
  speakersDirectory(): PartitionOnly {
    return { PK: DIRECTORY_PARTITION.SPEAKERS };
  },

  venue(venueId: string): PrimaryKey {
    return { PK: DIRECTORY_PARTITION.VENUES, SK: `${KEY_PREFIX.VENUE}${venueId}` };
  },
  venuesDirectory(): PartitionOnly {
    return { PK: DIRECTORY_PARTITION.VENUES };
  },

  campaign(campaignId: string): PrimaryKey {
    return { PK: DIRECTORY_PARTITION.CAMPAIGNS, SK: `${KEY_PREFIX.CAMPAIGN}${campaignId}` };
  },
  campaignsDirectory(): PartitionOnly {
    return { PK: DIRECTORY_PARTITION.CAMPAIGNS };
  },

  adminUser(adminId: string): PrimaryKey {
    return { PK: DIRECTORY_PARTITION.ADMINS, SK: `${KEY_PREFIX.ADMIN}${adminId}` };
  },
  adminsDirectory(): PartitionOnly {
    return { PK: DIRECTORY_PARTITION.ADMINS };
  },

  // ── Singleton.
  siteSettings(): PrimaryKey {
    return { PK: SINGLETON_KEY.SETTINGS, SK: SINGLETON_KEY.SETTINGS };
  },

  // ── Shadow items: secondary lookup views written into the BASE table's own PK/SK space
  //    (not a GSI) for alternate keys that need to resolve to a Registration. Each shadow
  //    item stores only the immutable fields needed to locate the primary item (eventId,
  //    registeredAt, registrationId) — never mutable fields like `status` — so a status change
  //    on a registration never has to fan out to these. The one exception is the UTM-source
  //    shadow, which intentionally denormalizes reporting fields; see below.
  registrationEmailShadow(email: string, registeredAt: string, registrationId: string): PrimaryKey {
    return {
      PK: `${KEY_PREFIX.REGISTRATIONEMAIL}${normalizeEmail(email)}`,
      SK: `${KEY_PREFIX.REGISTRATION}${registeredAt}#${registrationId}`,
    };
  },
  registrationsByEmailCollection(email: string): PartitionOnly {
    return { PK: `${KEY_PREFIX.REGISTRATIONEMAIL}${normalizeEmail(email)}` };
  },

  registrationIdShadow(registrationId: string): PrimaryKey {
    return { PK: `${KEY_PREFIX.REGISTRATIONID}${registrationId}`, SK: SK_SENTINEL.POINTER };
  },

  /** Added in Milestone 3. A conditional `Put` against this exact key
   *  (`ConditionExpression: attribute_not_exists(PK)`) inside the registration-creation
   *  transaction is what makes idempotency atomic: if two requests race with the same key,
   *  DynamoDB guarantees only one of those Puts succeeds — the other's whole transaction is
   *  cancelled, and the repository resolves the winner's registration instead of creating a
   *  second one. See dynamodb-registration.repository.ts. */
  idempotencyKeyShadow(idempotencyKey: string): PrimaryKey {
    return { PK: `${KEY_PREFIX.IDEMPOTENCYKEY}${idempotencyKey}`, SK: SK_SENTINEL.POINTER };
  },

  /** Intentionally denormalizes a small reporting-relevant subset (see docs/DYNAMODB_SCHEMA.md
   *  §Shadow items) so `GET /analytics`-style aggregation never has to re-fetch each
   *  registration individually. A registration's status change is the one field that must be
   *  kept in sync here — a documented, bounded cost, not an open-ended one. */
  utmSourceShadow(
    utmSource: string,
    utmCampaign: string,
    registeredAt: string,
    registrationId: string
  ): PrimaryKey {
    return {
      PK: `${KEY_PREFIX.UTMSOURCE}${utmSource}#${utmCampaign}`,
      SK: `${KEY_PREFIX.REGISTRATION}${registeredAt}#${registrationId}`,
    };
  },
  registrationsByUtmSourceCollection(utmSource: string, utmCampaign: string): PartitionOnly {
    return { PK: `${KEY_PREFIX.UTMSOURCE}${utmSource}#${utmCampaign}` };
  },

  // ── GSI1: unique alternate-key lookups — exactly one item per key.
  gsi1EventBySlug(slug: string): Gsi1Key {
    return { GSI1PK: `${KEY_PREFIX.EVENTSLUG}${slug}`, GSI1SK: KEY_PREFIX.EVENT };
  },
  gsi1AdminByEmail(email: string): Gsi1Key {
    return { GSI1PK: `${KEY_PREFIX.ADMINEMAIL}${normalizeEmail(email)}`, GSI1SK: KEY_PREFIX.ADMIN };
  },

  // ── GSI2: category listings sorted by time — one-to-many, ordered by a timestamp.
  gsi2EventByStatus(status: string, startsAt: string, eventId: string): Gsi2Key {
    return { GSI2PK: `${KEY_PREFIX.EVENTSTATUS}${status}`, GSI2SK: `${startsAt}#${eventId}` };
  },
  gsi2EventsByStatusCollection(status: string): { GSI2PK: string } {
    return { GSI2PK: `${KEY_PREFIX.EVENTSTATUS}${status}` };
  },

  /** Sparse — only present on a Registration item when `campaignId` is set. */
  gsi2RegistrationByCampaign(campaignId: string, registeredAt: string, registrationId: string): Gsi2Key {
    return { GSI2PK: `${KEY_PREFIX.CAMPAIGN}${campaignId}`, GSI2SK: `${registeredAt}#${registrationId}` };
  },
  gsi2RegistrationsByCampaignCollection(campaignId: string): { GSI2PK: string } {
    return { GSI2PK: `${KEY_PREFIX.CAMPAIGN}${campaignId}` };
  },

  gsi2ReminderByStatus(status: string, sendAt: string, reminderId: string): Gsi2Key {
    return { GSI2PK: `${KEY_PREFIX.REMINDERSTATUS}${status}`, GSI2SK: `${sendAt}#${reminderId}` };
  },
  /** This is the query the reminder scheduler polls: GSI2PK = pending, GSI2SK <= now. */
  gsi2RemindersByStatusCollection(status: string): { GSI2PK: string } {
    return { GSI2PK: `${KEY_PREFIX.REMINDERSTATUS}${status}` };
  },

  // ── Session (Milestone 4). Primary key IS the token hash — the most frequent, most
  //    latency-sensitive lookup (once per authenticated request), so it gets a direct GetItem
  //    rather than a GSI hop.
  session(tokenHash: string): PrimaryKey {
    return { PK: `${KEY_PREFIX.SESSION}${tokenHash}`, SK: SK_SENTINEL.METADATA };
  },

  // ── GSI2 continued: sessions by admin (for "list my devices" / "log out everywhere"),
  //    same "category sorted by time" shape as everything else on GSI2.
  gsi2SessionByAdminUser(adminUserId: string, createdAt: string, sessionId: string): Gsi2Key {
    return { GSI2PK: `${KEY_PREFIX.ADMINSESSIONS}${adminUserId}`, GSI2SK: `${createdAt}#${sessionId}` };
  },
  gsi2SessionsByAdminUserCollection(adminUserId: string): { GSI2PK: string } {
    return { GSI2PK: `${KEY_PREFIX.ADMINSESSIONS}${adminUserId}` };
  },

  /** Login rate-limit counter (Milestone 4). `bucket` is a fixed time-window identifier (see
   *  lib/auth/rate-limiter.ts) baked directly into the key, so each window is a brand-new item
   *  — incrementing it is always a single atomic `ADD`, with no read-modify-write race and no
   *  reset logic needed. A TTL attribute lets old windows expire on their own. */
  rateLimitCounter(scope: string, identifier: string, bucket: number): PrimaryKey {
    return { PK: `${KEY_PREFIX.RATELIMIT}${scope}#${identifier}#${bucket}`, SK: SK_SENTINEL.METADATA };
  },

  // ── GSI3: Registration lookup by phone (the primary contact channel for this business —
  //    every confirmation/reminder already goes out over WhatsApp). Email lookup deliberately
  //    goes through the `registrationEmailShadow` base-table item above instead of a 4th GSI —
  //    see docs/DYNAMODB_SCHEMA.md for why.
  gsi3RegistrationByPhone(phone: string, registeredAt: string, registrationId: string): Gsi3Key {
    return { GSI3PK: `${KEY_PREFIX.PHONE}${phone}`, GSI3SK: `${registeredAt}#${registrationId}` };
  },
  gsi3RegistrationsByPhoneCollection(phone: string): { GSI3PK: string } {
    return { GSI3PK: `${KEY_PREFIX.PHONE}${phone}` };
  },
};
