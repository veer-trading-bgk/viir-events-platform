import type { ID, ISODateString } from "./common";
import type { RegistrationStatus } from "@/constants/registration";
import type { UtmAttribution } from "./utm";

/** Matches DATABASE_SCHEMA.md `Registration`. */
export interface Registration {
  id: ID;
  eventId: ID;
  name: string;
  email: string;
  phone: string;
  city: string | null;
  /** Answers to the event's `registrationQuestions`, keyed by question `id`. */
  customFieldResponses: Record<string, string | boolean | number>;
  utmId: ID | null;
  campaignId: ID | null;
  idempotencyKey: string;
  status: RegistrationStatus;
  ipAddress: string | null;
  registeredAt: ISODateString;
  updatedAt: ISODateString;
  /** Last-touch attribution — whatever campaign parameters were present at the moment this
   *  visitor registered. `null` for direct/organic traffic with no UTM parameters at all.
   *  Added in Milestone 7; captured since Milestone 3 but never previously exposed past the
   *  DynamoDB item (`fromRegistrationItem` used to strip it before it reached any caller). */
  utm: UtmAttribution | null;
  /** First-touch attribution — the campaign parameters present on this visitor's very first
   *  visit (any page), persisted via a long-lived first-party cookie and carried through to
   *  registration even if later visits/registration happen with different or no UTM params.
   *  `null` when no first-touch cookie existed (e.g. a visitor who arrived and registered before
   *  Milestone 7 shipped, or with cookies blocked). New in Milestone 7. */
  firstTouchUtm: UtmAttribution | null;
}

/** Minimal shape echoed back to the visitor on successful registration — see API_SPEC.md
 *  `POST /register` response. Intentionally excludes internal fields (ipAddress, campaignId). */
export interface RegistrationConfirmation {
  registrationId: ID;
  status: RegistrationStatus;
  event: {
    slug: string;
    title: string;
    startsAt: ISODateString;
    timezone: string;
  };
}

/**
 * Added in Milestone 3. `RegistrationRepository.listByUtmSource` reads the `UTMSOURCE#<source>#
 * <campaign>` shadow item (see `lib/db/models/registration.model.ts`'s `UtmSourceShadowItem`),
 * which intentionally denormalizes only a reporting-relevant subset — not the full
 * `Registration` — specifically so a `GET /analytics` breakdown never has to re-fetch every
 * matching primary item. Returning the full `Registration` type from that query would either
 * be a lie (fields silently missing) or force an N+1 read per result, defeating the shadow
 * item's entire purpose — so this is its own, honestly-scoped type instead.
 */
export interface RegistrationAttributionSummary {
  registrationId: ID;
  eventId: ID;
  registeredAt: ISODateString;
  status: RegistrationStatus;
  utmSource: string;
  utmMedium: string | null;
  utmCampaign: string;
}
