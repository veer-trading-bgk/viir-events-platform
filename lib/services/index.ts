export { SlugService } from "./slug.service";
export { EventService } from "./event.service";
export { RegistrationService } from "./registration.service";
export type { RegisterContext, RegisterResult } from "./registration.service";
export { SettingsService } from "./settings.service";
export { AuthService } from "./auth.service";
export type { LoginContext, LoginResult, ValidatedSession } from "./auth.service";
export { SpeakerService } from "./speaker.service";
export { VenueService } from "./venue.service";
export { CampaignService } from "./campaign.service";
export type { CampaignAttributionSummary } from "./campaign.service";
export { DashboardService } from "./dashboard.service";
export type { DashboardSummary, RecentRegistration } from "./dashboard.service";
export { AnalyticsService } from "./analytics.service";
export type {
  AnalyticsOverview,
  EventRegistrationCount,
  CampaignRegistrationCount,
  EventAttributionBreakdown,
  SourceBreakdownEntry,
  UtmBreakdownEntry,
  ConversionTrendPoint,
} from "./analytics.service";
export * from "./factory";
