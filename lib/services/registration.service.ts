import type { EventRepository, RegistrationRepository } from "@/lib/db/repositories";
import { toEmbeddedUtm } from "@/lib/db/models/utm.model";
import { generateId } from "@/lib/id";
import { isInFuture } from "@/lib/date";
import { logger } from "@/lib/logger";
import { ApiError, getErrorMessage } from "@/lib/errors";
import { checkAndIncrementRateLimit, type RateLimiter } from "@/lib/auth/rate-limiter";
import { EVENT_STATUS } from "@/constants/event";
import { REGISTRATION_STATUS } from "@/constants/registration";
import { REGISTRATION_RATE_LIMIT } from "@/constants/auth";
import type { CreateRegistrationInput } from "@/lib/validation";
import type { Registration, RegistrationConfirmation } from "@/types";
import type { CursorPaginationParams, CursorPaginationResult } from "@/types/common";

const CSV_COLUMNS = [
  "id",
  "name",
  "email",
  "phone",
  "city",
  "status",
  "registeredAt",
] as const;

/** Last-touch UTM fields, flattened onto their own CSV columns (Milestone 7) — `registration.utm`
 *  is a nested object, not a direct column, so these are computed rather than looked up by key
 *  like `CSV_COLUMNS` above. First-touch is deliberately omitted from the export: last-touch is
 *  what marketing analysts reconcile against ad-platform campaign reports; first-touch stays
 *  available via the registration detail API/UI for anyone who needs it. */
const UTM_CSV_COLUMNS = ["utm_source", "utm_medium", "utm_campaign"] as const;

function csvEscape(value: unknown): string {
  const str = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

export interface RegisterContext {
  ipAddress: string | null;
}

export interface RegisterResult {
  confirmation: RegistrationConfirmation;
  /** `false` when this call resolved an already-used idempotency key rather than creating a
   *  new registration — the API route uses this to return `200` instead of `201`. */
  isNew: boolean;
}

/**
 * Business logic for registration. The only mutation path a visitor's browser calls directly
 * (see docs/API_SPEC.md `POST /register`) — this replaces V1's `localStorage`-relay pattern
 * entirely: the route calls this service synchronously and the response IS the confirmation,
 * with nothing deferred to a second page's `useEffect`.
 */
export class RegistrationService {
  constructor(
    private readonly eventRepository: EventRepository,
    private readonly registrationRepository: RegistrationRepository,
    /** Injected (defaulting to the real, DynamoDB-backed limiter) for the same reason
     *  `AuthService` injects one — constructing this service in a unit test must never make a
     *  real network call. See rate-limiter.test.ts for the limiter's own correctness. */
    private readonly rateLimiter: RateLimiter = checkAndIncrementRateLimit
  ) {}

  async register(input: CreateRegistrationInput, context: RegisterContext): Promise<RegisterResult> {
    if (context.ipAddress) {
      const rateLimit = await this.rateLimiter(
        "register",
        context.ipAddress,
        REGISTRATION_RATE_LIMIT.WINDOW_SECONDS,
        REGISTRATION_RATE_LIMIT.MAX_ATTEMPTS_PER_IP
      );
      if (!rateLimit.allowed) {
        logger.info("registration_failure", { eventId: input.eventId, reason: "rate_limited" });
        throw ApiError.rateLimited("Too many registration attempts. Please try again later.");
      }
    }

    const event = await this.eventRepository.getById(input.eventId);

    if (!event) {
      logger.info("registration_failure", { eventId: input.eventId, reason: "event_not_found" });
      throw ApiError.notFound("Event not found");
    }

    // Fast-fail pre-checks for a clear error message on the common path. The DynamoDB
    // transaction's ConditionExpression (see dynamodb-registration.repository.ts) is the
    // authoritative, race-condition-proof enforcement of these same two rules — two requests
    // that both pass these checks simultaneously are still resolved correctly by that
    // transaction, one succeeding and one seeing the event as full/closed.
    if (event.status !== EVENT_STATUS.PUBLISHED) {
      logger.info("registration_failure", { eventId: event.id, reason: "event_not_open" });
      throw ApiError.gone("This event is not currently open for registration");
    }
    if (!isInFuture(event.startsAt)) {
      logger.info("registration_failure", { eventId: event.id, reason: "registration_window_closed" });
      throw ApiError.gone("Registration for this event has closed");
    }
    if (event.capacity !== null && event.registrationCount >= event.capacity) {
      logger.info("registration_failure", { eventId: event.id, reason: "event_at_capacity" });
      throw ApiError.conflict("This event is full");
    }

    const now = new Date().toISOString();
    const embeddedUtm = toEmbeddedUtm(input.utm, now);
    const embeddedFirstTouchUtm = toEmbeddedUtm(input.firstTouchUtm, now);

    const registration: Registration = {
      id: generateId(),
      eventId: event.id,
      name: input.name,
      email: input.email,
      phone: input.phone,
      city: input.city ?? null,
      customFieldResponses: input.answers ?? {},
      utmId: null,
      campaignId: input.campaignId ?? null,
      idempotencyKey: input.idempotencyKey,
      status: REGISTRATION_STATUS.REGISTERED,
      ipAddress: context.ipAddress,
      registeredAt: now,
      updatedAt: now,
      utm: embeddedUtm,
      firstTouchUtm: embeddedFirstTouchUtm,
    };

    try {
      const result = await this.registrationRepository.create(registration, embeddedUtm, embeddedFirstTouchUtm);

      if (result.isNew) {
        logger.info("registration_success", { eventId: event.id, registrationId: result.registration.id });
      } else {
        logger.info("registration_idempotent_replay", {
          eventId: event.id,
          registrationId: result.registration.id,
        });
      }

      return {
        isNew: result.isNew,
        confirmation: {
          registrationId: result.registration.id,
          status: result.registration.status,
          event: { slug: event.slug, title: event.title, startsAt: event.startsAt, timezone: event.timezone },
        },
      };
    } catch (error) {
      logger.error("registration_failure", { eventId: event.id, reason: getErrorMessage(error) });
      throw error;
    }
  }

  /** Powers the admin Registration Management table. Registrations are colocated under their
   *  event's own DynamoDB partition (see docs/DYNAMODB_SCHEMA.md) — there is no zero-scan way
   *  to list registrations across every event at once, so this is deliberately scoped to one
   *  event at a time, matching the access pattern that actually exists. */
  async listForEvent(
    eventId: string,
    params?: CursorPaginationParams
  ): Promise<CursorPaginationResult<Registration>> {
    return this.registrationRepository.listByEvent(eventId, params);
  }

  async getById(registrationId: string): Promise<Registration | null> {
    return this.registrationRepository.getById(registrationId);
  }

  /** Streams every registration for one event as CSV — deliberately not paginated (an export
   *  is expected to be complete), bounded by how many registrations a single event realistically
   *  has (thousands, not millions — see docs/DYNAMODB_SCHEMA.md's scaling notes). */
  async exportCsvForEvent(eventId: string): Promise<string> {
    const rows: string[] = [[...CSV_COLUMNS, ...UTM_CSV_COLUMNS].join(",")];
    let cursor: string | undefined;

    do {
      const page = await this.registrationRepository.listByEvent(eventId, { cursor, limit: 100 });
      for (const registration of page.items) {
        const baseColumns = CSV_COLUMNS.map((column) => csvEscape(registration[column]));
        const utmColumns = [
          csvEscape(registration.utm?.utmSource),
          csvEscape(registration.utm?.utmMedium),
          csvEscape(registration.utm?.utmCampaign),
        ];
        rows.push([...baseColumns, ...utmColumns].join(","));
      }
      cursor = page.nextCursor;
    } while (cursor);

    return rows.join("\n");
  }
}
