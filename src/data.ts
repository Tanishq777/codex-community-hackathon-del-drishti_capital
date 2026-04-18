import "../data.js";
import type { Campaign, SeedData } from "./types";

declare global {
  interface Window {
    SAHAAYA_SEED_DATA?: SeedData;
  }
}

export const seedData: SeedData = window.SAHAAYA_SEED_DATA || {
  campaigns: [],
  adminOrganizations: [],
};

export const campaigns = seedData.campaigns;
export const adminOrganizations = seedData.adminOrganizations;

export const causeOptions = ["all", "Education", "Climate", "Livelihood", "Health"] as const;

export const defaultCampaignId =
  campaigns.find((campaign) => campaign.id === "solar-hostels")?.id || campaigns[0]?.id || "";

export function getCampaign(campaignId?: string): Campaign | undefined {
  return campaigns.find((campaign) => campaign.id === campaignId) || campaigns[0];
}

export function getCampaignById(campaignId: string): Campaign | undefined {
  return campaigns.find((campaign) => campaign.id === campaignId);
}
