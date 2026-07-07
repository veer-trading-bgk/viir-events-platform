import type { Registration, RegistrationAttributionSummary } from "@/types";
import type { CursorPaginationParams, CursorPaginationResult } from "@/types/common";
import type { EmbeddedUtmData } from "@/lib/db/models/utm.model";

export interface CreateRegistrationResult {
  registration: Registration;
  /** `false` when this call resolved to an existing registration because its idempotency key
   *  had already been used — the caller (RegistrationService / the `POST /register` route)
   *  uses this to choose a `201` vs `200` response, per docs/API_SPEC.md. */
  isNew: boolean;
}

/**
 * Interface only — no implementation (Milestone 3+). See docs/DYNAMODB_SCHEMA.md for how each
 * method maps to a zero-scan query.
 */
export interface RegistrationRepository {
  /**
   * Takes a fully-formed `Registration` (the service layer generates `id`/`registeredAt`/
   * `status`/`ipAddress` — that's business logic, not data access) plus its already-resolved
   * embedded UTM data, and writes the primary item plus its email/id/idempotency-key/(optional)
   * UTM-source shadow items in one atomic `TransactWriteItems` call, alongside a conditional
   * increment of the parent Event's `registrationCount` (rejecting the whole write if the event
   * is not published or is at capacity). If the idempotency key was already used, resolves and
   * returns the *existing* registration instead of throwing or creating a duplicate — see
   * `dynamodb-registration.repository.ts` for exactly how the transaction's
   * `CancellationReasons` are interpreted to tell "duplicate key" apart from "event full."
   */
  create(
    registration: Registration,
    utm: EmbeddedUtmData | null,
    /** First-touch attribution (Milestone 7) — optional; omitted entirely means "no first-touch
     *  cookie was present," not "don't record attribution." */
    firstTouchUtm?: EmbeddedUtmData | null
  ): Promise<CreateRegistrationResult>;

  /** Resolves via the registration-ID shadow item, then the primary item — see
   *  registration.model.ts's `RegistrationIdShadowItem` for why this is a two-step read rather
   *  than a single GetItem. Powers `GET /registrations/:id`. */
  getById(registrationId: string): Promise<Registration | null>;

  /** Query on the event's own partition, `SK begins_with "REGISTRATION#"` — no GSI needed.
   *  Powers the admin per-event registration list/export. */
  listByEvent(eventId: string, params?: CursorPaginationParams): Promise<CursorPaginationResult<Registration>>;

  /** GSI3 query (`PHONE#<phone>`) across all events — "has this person registered before." */
  listByPhone(phone: string): Promise<Registration[]>;

  /** Resolves via the registration-email shadow item(s), then each primary item. */
  listByEmail(email: string): Promise<Registration[]>;

  /** GSI2 query (`CAMPAIGN#<campaignId>`, sparse) across all events. */
  listByCampaign(campaignId: string, params?: CursorPaginationParams): Promise<CursorPaginationResult<Registration>>;

  /** Query on the `UTMSOURCE#<source>#<campaign>` shadow-item partition — the
   *  `GET /analytics bySource` breakdown reads from here, not from re-fetching every matching
   *  primary item. Returns `RegistrationAttributionSummary`, not full `Registration` — see that
   *  type's docstring in types/registration.ts for why. */
  listByUtmSource(
    utmSource: string,
    utmCampaign: string,
    params?: CursorPaginationParams
  ): Promise<CursorPaginationResult<RegistrationAttributionSummary>>;

  /** Updates `status` on the primary item and, when the registration has a UTM-source shadow,
   *  on that shadow too (see registration.model.ts's documented fan-out). */
  updateStatus(registrationId: string, status: Registration["status"]): Promise<Registration>;
}
