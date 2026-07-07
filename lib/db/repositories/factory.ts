import { DynamoDbEventRepository } from "./dynamodb-event.repository";
import { DynamoDbRegistrationRepository } from "./dynamodb-registration.repository";
import { DynamoDbSpeakerRepository } from "./dynamodb-speaker.repository";
import { DynamoDbVenueRepository } from "./dynamodb-venue.repository";
import { DynamoDbCampaignRepository } from "./dynamodb-campaign.repository";
import { DynamoDbSiteSettingsRepository } from "./dynamodb-site-settings.repository";
import { DynamoDbAdminUserRepository } from "./dynamodb-admin-user.repository";
import { DynamoDbSessionRepository } from "./dynamodb-session.repository";
import type { EventRepository } from "./event.repository";
import type { RegistrationRepository } from "./registration.repository";
import type { SpeakerRepository } from "./speaker.repository";
import type { VenueRepository } from "./venue.repository";
import type { CampaignRepository } from "./campaign.repository";
import type { SiteSettingsRepository } from "./site-settings.repository";
import type { AdminUserRepository } from "./admin-user.repository";
import type { SessionRepository } from "./session.repository";

/**
 * Process-wide singleton accessors for every repository implemented so far.
 *
 * `ReminderRepository` and `AttendanceRepository` remain interface-only — Reminder Scheduler
 * and Attendance tracking are still out of scope (not commissioned by any milestone yet).
 * `AdminUserRepository` and `SessionRepository` are implemented as of Milestone 4
 * (Authentication & Admin Foundation), which is what actually needs them.
 *
 * Services take a repository via constructor injection (see lib/services/*) — these functions
 * exist so route handlers don't need to know about concrete classes, not to hide the
 * repositories from tests, which construct `DynamoDb*Repository` directly with a mocked client.
 */

let eventRepository: EventRepository | undefined;
let registrationRepository: RegistrationRepository | undefined;
let speakerRepository: SpeakerRepository | undefined;
let venueRepository: VenueRepository | undefined;
let campaignRepository: CampaignRepository | undefined;
let siteSettingsRepository: SiteSettingsRepository | undefined;
let adminUserRepository: AdminUserRepository | undefined;
let sessionRepository: SessionRepository | undefined;

export function getEventRepository(): EventRepository {
  if (!eventRepository) eventRepository = new DynamoDbEventRepository();
  return eventRepository;
}

export function getRegistrationRepository(): RegistrationRepository {
  if (!registrationRepository) registrationRepository = new DynamoDbRegistrationRepository();
  return registrationRepository;
}

export function getSpeakerRepository(): SpeakerRepository {
  if (!speakerRepository) speakerRepository = new DynamoDbSpeakerRepository();
  return speakerRepository;
}

export function getVenueRepository(): VenueRepository {
  if (!venueRepository) venueRepository = new DynamoDbVenueRepository();
  return venueRepository;
}

export function getCampaignRepository(): CampaignRepository {
  if (!campaignRepository) campaignRepository = new DynamoDbCampaignRepository();
  return campaignRepository;
}

export function getSiteSettingsRepository(): SiteSettingsRepository {
  if (!siteSettingsRepository) siteSettingsRepository = new DynamoDbSiteSettingsRepository();
  return siteSettingsRepository;
}

export function getAdminUserRepository(): AdminUserRepository {
  if (!adminUserRepository) adminUserRepository = new DynamoDbAdminUserRepository();
  return adminUserRepository;
}

export function getSessionRepository(): SessionRepository {
  if (!sessionRepository) sessionRepository = new DynamoDbSessionRepository();
  return sessionRepository;
}
