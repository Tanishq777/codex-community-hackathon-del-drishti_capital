import type {
  AiStatus,
  CampaignAssistantResult,
  MatchResult,
  NavigationChatResult,
  PublicVerification,
  SurveyAnalysis,
  VerificationResult,
} from "./types";

export class ApiError extends Error {
  status?: number;
  payload?: unknown;
}

export async function apiJson<T>(pathname: string, options: RequestInit = {}): Promise<T> {
  const headers = {
    Accept: "application/json",
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(options.headers || {}),
  };
  const response = await fetch(pathname, { ...options, headers });
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new ApiError(
      typeof payload?.message === "string" ? payload.message : `Request failed with status ${response.status}.`,
    );
    error.status = response.status;
    error.payload = payload;
    throw error;
  }

  return payload as T;
}

export const api = {
  aiStatus: () => apiJson<AiStatus>("/api/ai/status"),
  publicVerification: (campaignId: string) =>
    apiJson<PublicVerification>(`/api/campaigns/${encodeURIComponent(campaignId)}/verification`),
  matchCampaigns: (body: unknown) =>
    apiJson<MatchResult>("/api/ai/match-campaigns", { method: "POST", body: JSON.stringify(body) }),
  verifyNgo: (body: unknown) =>
    apiJson<VerificationResult>("/api/ai/verify-ngo", { method: "POST", body: JSON.stringify(body) }),
  surveyAnalysis: (body: unknown) =>
    apiJson<SurveyAnalysis>("/api/ai/survey-analysis", { method: "POST", body: JSON.stringify(body) }),
  campaignAssistant: (body: unknown) =>
    apiJson<CampaignAssistantResult>("/api/ai/campaign-assistant", { method: "POST", body: JSON.stringify(body) }),
  navigationChat: (body: unknown) =>
    apiJson<NavigationChatResult>("/api/ai/navigation-chat", { method: "POST", body: JSON.stringify(body) }),
};
