import { ENTITY_TYPE } from "@/constants/db";
import { Keys } from "@/lib/db/keys";
import type { Registration } from "@/types/registration";
import type { FullItemEnvelope } from "./base";
import type { EmbeddedUtmData } from "./utm.model";

export interface RegistrationItem extends FullItemEnvelope, Registration {
  entityType: typeof ENTITY_TYPE.REGISTRATION;
  // `utm` and `firstTouchUtm` are inherited from `Registration` (types/registration.ts) — see
  // utm.model.ts for why they're embedded here rather than a separate item.
}

/** Minimal, immutable pointer — deliberately does NOT duplicate mutable fields like `status`,
 *  so a status change never has to fan out here. Resolving it is a two-step read (pointer,
 *  then the real item at `EVENT#<eventId>/REGISTRATION#<registeredAt>#<registrationId>`); how
 *  that resolve happens is a repository-implementation concern (Milestone 3+), not this model. */
export interface RegistrationEmailShadowItem extends FullItemEnvelope {
  entityType: typeof ENTITY_TYPE.REGISTRATION_EMAIL_SHADOW;
  eventId: string;
  registeredAt: string;
  registrationId: string;
}

/** Same immutable-pointer shape as the email shadow, keyed by registration ID alone — this is
 *  what makes `GET /registrations/:id` (API_SPEC.md) resolvable without already knowing the
 *  event ID. */
export interface RegistrationIdShadowItem extends FullItemEnvelope {
  entityType: typeof ENTITY_TYPE.REGISTRATION_ID_SHADOW;
  eventId: string;
  registeredAt: string;
  registrationId: string;
}

/**
 * Unlike the two shadows above, this one intentionally denormalizes reporting-relevant fields
 * (not just a pointer) so `GET /analytics`-style aggregation queries this directly instead of
 * re-fetching every matching registration individually. `status` is duplicated here on
 * purpose to support show-up-rate-by-source reporting — the one field a status transition
 * must also update on this item, a bounded, documented cost (see docs/DYNAMODB_SCHEMA.md).
 */
export interface UtmSourceShadowItem extends FullItemEnvelope {
  entityType: typeof ENTITY_TYPE.UTM_SOURCE_SHADOW;
  eventId: string;
  registrationId: string;
  registeredAt: string;
  status: Registration["status"];
  utmSource: string;
  utmMedium: string | null;
  utmCampaign: string;
}

/**
 * Added in Milestone 3. A conditional `Put` against this item
 * (`ConditionExpression: attribute_not_exists(PK)`) inside the same transaction as the primary
 * item is what makes registration creation atomically idempotent — see
 * `dynamodb-registration.repository.ts`.
 */
export interface RegistrationIdempotencyShadowItem extends FullItemEnvelope {
  entityType: typeof ENTITY_TYPE.REGISTRATION_IDEMPOTENCY_SHADOW;
  eventId: string;
  registeredAt: string;
  registrationId: string;
}

/** Everything a single registration write needs to persist together (ideally via one
 *  `TransactWriteItems` call so the primary item and its shadows never drift out of sync). */
export interface RegistrationItemSet {
  primary: RegistrationItem;
  emailShadow: RegistrationEmailShadowItem;
  idShadow: RegistrationIdShadowItem;
  idempotencyShadow: RegistrationIdempotencyShadowItem;
  /** `null` when the registration carries no UTM source (e.g. direct/organic traffic) — there
   *  is nothing to report on, so no shadow item is written. */
  utmShadow: UtmSourceShadowItem | null;
}

export function toRegistrationItems(
  registration: Registration,
  utm: EmbeddedUtmData | null,
  /** First-touch attribution (Milestone 7) — optional, defaulting to `null`, so every existing
   *  caller (and test) that only ever passed `utm` keeps working unchanged. */
  firstTouchUtm: EmbeddedUtmData | null = null
): RegistrationItemSet {
  const eventId = registration.eventId;
  const { registeredAt, id: registrationId, email, phone, campaignId, status } = registration;

  const primary: RegistrationItem = {
    ...Keys.registration(eventId, registeredAt, registrationId),
    ...Keys.gsi3RegistrationByPhone(phone, registeredAt, registrationId),
    ...(campaignId ? Keys.gsi2RegistrationByCampaign(campaignId, registeredAt, registrationId) : {}),
    entityType: ENTITY_TYPE.REGISTRATION,
    ...registration,
    utm,
    firstTouchUtm,
  };

  const emailShadow: RegistrationEmailShadowItem = {
    ...Keys.registrationEmailShadow(email, registeredAt, registrationId),
    entityType: ENTITY_TYPE.REGISTRATION_EMAIL_SHADOW,
    eventId,
    registeredAt,
    registrationId,
  };

  const idShadow: RegistrationIdShadowItem = {
    ...Keys.registrationIdShadow(registrationId),
    entityType: ENTITY_TYPE.REGISTRATION_ID_SHADOW,
    eventId,
    registeredAt,
    registrationId,
  };

  const idempotencyShadow: RegistrationIdempotencyShadowItem = {
    ...Keys.idempotencyKeyShadow(registration.idempotencyKey),
    entityType: ENTITY_TYPE.REGISTRATION_IDEMPOTENCY_SHADOW,
    eventId,
    registeredAt,
    registrationId,
  };

  const utmShadow: UtmSourceShadowItem | null =
    utm?.utmSource && utm?.utmCampaign
      ? {
          ...Keys.utmSourceShadow(utm.utmSource, utm.utmCampaign, registeredAt, registrationId),
          entityType: ENTITY_TYPE.UTM_SOURCE_SHADOW,
          eventId,
          registrationId,
          registeredAt,
          status,
          utmSource: utm.utmSource,
          utmMedium: utm.utmMedium ?? null,
          utmCampaign: utm.utmCampaign,
        }
      : null;

  return { primary, emailShadow, idShadow, idempotencyShadow, utmShadow };
}

export function fromRegistrationItem(item: RegistrationItem): Registration {
  const {
    PK: _PK,
    SK: _SK,
    GSI1PK: _GSI1PK,
    GSI1SK: _GSI1SK,
    GSI2PK: _GSI2PK,
    GSI2SK: _GSI2SK,
    GSI3PK: _GSI3PK,
    GSI3SK: _GSI3SK,
    entityType: _entityType,
    ...registration
  } = item;
  // `utm`/`firstTouchUtm` are kept (not stripped) — Milestone 7's Admin Analytics (UTM
  // Breakdown, Registrations by Source) and the registration detail view both need them.
  // Older items written before Milestone 7 simply won't have `firstTouchUtm`; it comes back as
  // `undefined` from DynamoDB, normalized to `null` to match the `Registration` type's contract.
  return { ...registration, firstTouchUtm: registration.firstTouchUtm ?? null };
}
