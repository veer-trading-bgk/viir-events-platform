import type { ID, ISODateString } from "./common";

/** Matches DATABASE_SCHEMA.md `UTM`. */
export interface Utm {
  id: ID;
  registrationId: ID | null;
  campaignId: ID | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmTerm: string | null;
  utmContent: string | null;
  fbclid: string | null;
  fbp: string | null;
  fbc: string | null;
  gclid: string | null;
  referrerUrl: string | null;
  landingPageUrl: string | null;
  capturedAt: ISODateString;
}

/** Attribution payload accepted on `POST /register` — see API_SPEC.md. A subset of `Utm`'s
 *  fields; the server fills in `id`, `registrationId`, and `capturedAt`. */
export type UtmInput = Partial<
  Pick<
    Utm,
    | "utmSource"
    | "utmMedium"
    | "utmCampaign"
    | "utmTerm"
    | "utmContent"
    | "fbclid"
    | "fbp"
    | "fbc"
    | "gclid"
    | "referrerUrl"
    | "landingPageUrl"
  >
>;

/** The shape of a captured attribution snapshot once embedded on a Registration — `id` and
 *  `registrationId` are dropped because both are implicit once embedded on the one owning
 *  Registration item (see lib/db/models/utm.model.ts). A Registration carries two of these:
 *  `utm` (last touch — captured fresh at registration time) and `firstTouchUtm` (first touch —
 *  persisted from the visitor's very first visit via a long-lived cookie; see
 *  lib/analytics/attribution.ts). Added in Milestone 7 (Analytics & Conversion Attribution). */
export type UtmAttribution = Omit<Utm, "id" | "registrationId">;
