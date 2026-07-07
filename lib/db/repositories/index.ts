export type { EventRepository } from "./event.repository";
export type { RegistrationRepository, CreateRegistrationResult } from "./registration.repository";
export type { SpeakerRepository } from "./speaker.repository";
export type { VenueRepository } from "./venue.repository";
export type { CampaignRepository } from "./campaign.repository";
export type { ReminderRepository } from "./reminder.repository";
export type { AttendanceRepository } from "./attendance.repository";
export type { AdminUserRepository } from "./admin-user.repository";
export type { SiteSettingsRepository } from "./site-settings.repository";
export type { SessionRepository } from "./session.repository";

// Concrete DynamoDB implementations. `ReminderRepository`/`AttendanceRepository` remain
// interface-only — see factory.ts for why.
export { DynamoDbEventRepository } from "./dynamodb-event.repository";
export { DynamoDbRegistrationRepository } from "./dynamodb-registration.repository";
export { DynamoDbSpeakerRepository } from "./dynamodb-speaker.repository";
export { DynamoDbVenueRepository } from "./dynamodb-venue.repository";
export { DynamoDbCampaignRepository } from "./dynamodb-campaign.repository";
export { DynamoDbSiteSettingsRepository, ensureDefaultSiteSettings } from "./dynamodb-site-settings.repository";
export { DynamoDbAdminUserRepository } from "./dynamodb-admin-user.repository";
export { DynamoDbSessionRepository } from "./dynamodb-session.repository";

export * from "./factory";
