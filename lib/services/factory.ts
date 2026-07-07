import {
  getEventRepository,
  getRegistrationRepository,
  getSiteSettingsRepository,
  getAdminUserRepository,
  getSessionRepository,
  getSpeakerRepository,
  getVenueRepository,
  getCampaignRepository,
} from "@/lib/db/repositories";
import { SlugService } from "./slug.service";
import { EventService } from "./event.service";
import { RegistrationService } from "./registration.service";
import { SettingsService } from "./settings.service";
import { AuthService } from "./auth.service";
import { SpeakerService } from "./speaker.service";
import { VenueService } from "./venue.service";
import { CampaignService } from "./campaign.service";
import { DashboardService } from "./dashboard.service";
import { AnalyticsService } from "./analytics.service";

let slugService: SlugService | undefined;
let eventService: EventService | undefined;
let registrationService: RegistrationService | undefined;
let settingsService: SettingsService | undefined;
let authService: AuthService | undefined;
let speakerService: SpeakerService | undefined;
let venueService: VenueService | undefined;
let campaignService: CampaignService | undefined;
let dashboardService: DashboardService | undefined;
let analyticsService: AnalyticsService | undefined;

export function getSlugService(): SlugService {
  if (!slugService) slugService = new SlugService(getEventRepository());
  return slugService;
}

export function getEventService(): EventService {
  if (!eventService) eventService = new EventService(getEventRepository(), getSlugService());
  return eventService;
}

export function getRegistrationService(): RegistrationService {
  if (!registrationService) {
    registrationService = new RegistrationService(getEventRepository(), getRegistrationRepository());
  }
  return registrationService;
}

export function getSettingsService(): SettingsService {
  if (!settingsService) settingsService = new SettingsService(getSiteSettingsRepository());
  return settingsService;
}

export function getAuthService(): AuthService {
  if (!authService) authService = new AuthService(getAdminUserRepository(), getSessionRepository());
  return authService;
}

export function getSpeakerService(): SpeakerService {
  if (!speakerService) speakerService = new SpeakerService(getSpeakerRepository());
  return speakerService;
}

export function getVenueService(): VenueService {
  if (!venueService) venueService = new VenueService(getVenueRepository());
  return venueService;
}

export function getCampaignService(): CampaignService {
  if (!campaignService) {
    campaignService = new CampaignService(getCampaignRepository(), getRegistrationRepository());
  }
  return campaignService;
}

export function getDashboardService(): DashboardService {
  if (!dashboardService) {
    dashboardService = new DashboardService(getEventRepository(), getRegistrationRepository());
  }
  return dashboardService;
}

export function getAnalyticsService(): AnalyticsService {
  if (!analyticsService) {
    analyticsService = new AnalyticsService(getEventRepository(), getRegistrationRepository(), getCampaignRepository());
  }
  return analyticsService;
}
