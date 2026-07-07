import { describe, it, expect, vi, beforeEach } from "vitest";
import { CampaignService } from "./campaign.service";
import type { CampaignRepository, RegistrationRepository } from "@/lib/db/repositories";
import type { Campaign, Registration } from "@/types";
import { REGISTRATION_STATUS } from "@/constants/registration";
import type { CreateCampaignInput, UpdateCampaignInput } from "@/lib/validation";

function makeCampaign(overrides: Partial<Campaign> = {}): Campaign {
  return {
    id: "campaign-1",
    name: "July Webinar Push",
    platform: "meta",
    externalCampaignId: null,
    startDate: null,
    endDate: null,
    budgetAmount: null,
    status: "active",
    createdAt: "2026-07-01T00:00:00.000Z",
    updatedAt: "2026-07-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeRegistration(overrides: Partial<Registration> = {}): Registration {
  return {
    id: "reg-1",
    eventId: "event-1",
    name: "Priya Sharma",
    email: "priya@example.com",
    phone: "9876543210",
    city: null,
    customFieldResponses: {},
    utmId: null,
    campaignId: "campaign-1",
    idempotencyKey: "idem_abcdefghij",
    status: REGISTRATION_STATUS.REGISTERED,
    ipAddress: null,
    registeredAt: "2026-07-01T10:00:00.000Z",
    updatedAt: "2026-07-01T10:00:00.000Z",
    utm: null,
    firstTouchUtm: null,
    ...overrides,
  };
}

function makeMockCampaignRepository(): CampaignRepository {
  return {
    getById: vi.fn(),
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  };
}

function makeMockRegistrationRepository(): RegistrationRepository {
  return {
    create: vi.fn(),
    getById: vi.fn(),
    listByEvent: vi.fn(),
    listByPhone: vi.fn(),
    listByEmail: vi.fn(),
    listByCampaign: vi.fn(),
    listByUtmSource: vi.fn(),
    updateStatus: vi.fn(),
  };
}

describe("CampaignService", () => {
  let campaignRepository: CampaignRepository;
  let registrationRepository: RegistrationRepository;
  let service: CampaignService;

  beforeEach(() => {
    campaignRepository = makeMockCampaignRepository();
    registrationRepository = makeMockRegistrationRepository();
    service = new CampaignService(campaignRepository, registrationRepository);
  });

  describe("create", () => {
    const input: CreateCampaignInput = { name: "July Webinar Push", platform: "meta", status: "active" };

    it("fills in defaults for optional fields and delegates to the repository", async () => {
      const created = makeCampaign();
      vi.mocked(campaignRepository.create).mockResolvedValue(created);

      const result = await service.create(input);

      expect(campaignRepository.create).toHaveBeenCalledWith({
        name: "July Webinar Push",
        platform: "meta",
        externalCampaignId: null,
        startDate: null,
        endDate: null,
        budgetAmount: null,
        status: "active",
      });
      expect(result).toBe(created);
    });

    it("propagates a repository failure without swallowing it", async () => {
      vi.mocked(campaignRepository.create).mockRejectedValue(new Error("write failed"));
      await expect(service.create(input)).rejects.toThrow("write failed");
    });
  });

  describe("update", () => {
    it("delegates to the repository and returns the updated campaign", async () => {
      const updated = makeCampaign({ status: "paused" });
      vi.mocked(campaignRepository.update).mockResolvedValue(updated);

      const patch: UpdateCampaignInput = { status: "paused" };
      const result = await service.update("campaign-1", patch);

      expect(campaignRepository.update).toHaveBeenCalledWith("campaign-1", patch);
      expect(result.status).toBe("paused");
    });
  });

  describe("delete", () => {
    it("delegates to the repository's delete method", async () => {
      await service.delete("campaign-1");
      expect(campaignRepository.delete).toHaveBeenCalledWith("campaign-1");
    });
  });

  describe("getAttribution", () => {
    it("throws 404 when the campaign does not exist", async () => {
      vi.mocked(campaignRepository.getById).mockResolvedValue(null);

      await expect(service.getAttribution("missing-campaign")).rejects.toMatchObject({ statusCode: 404 });
      expect(registrationRepository.listByCampaign).not.toHaveBeenCalled();
    });

    it("composes the campaign lookup with a listByCampaign query into a summary", async () => {
      vi.mocked(campaignRepository.getById).mockResolvedValue(makeCampaign());
      const registrations = [makeRegistration(), makeRegistration({ id: "reg-2" })];
      vi.mocked(registrationRepository.listByCampaign).mockResolvedValue({
        items: registrations,
        nextCursor: "cursor-2",
      });

      const result = await service.getAttribution("campaign-1", { limit: 20 });

      expect(registrationRepository.listByCampaign).toHaveBeenCalledWith("campaign-1", { limit: 20 });
      expect(result).toEqual({
        campaignId: "campaign-1",
        registrationsInPage: 2,
        registrations,
        nextCursor: "cursor-2",
      });
    });
  });
});
