export type Cause = "Education" | "Climate" | "Livelihood" | "Health";
export type FundingType = "Donate" | "Lend";

export interface CampaignUpdate {
  title: string;
  date: string;
  body: string;
  evidence: string;
}

export interface LoanNote {
  tenure: string;
  interest: string;
  risk: string;
}

export interface Campaign {
  id: string;
  title: string;
  org: string;
  cause: Cause;
  location: string;
  type: FundingType[];
  urgency: string;
  target: number;
  raised: number;
  donors: number;
  lenders: number;
  summary: string;
  problem: string;
  solution: string;
  impact: string;
  usage: [string, number][];
  timeline: string[];
  checks: string[];
  loan: LoanNote | null;
  updates: CampaignUpdate[];
}

export interface AdminOrganization {
  id: string;
  name: string;
  status: string;
  notes: string;
  canApprove: boolean;
}

export interface SeedData {
  campaigns: Campaign[];
  adminOrganizations: AdminOrganization[];
}

export interface Contribution {
  type: "Donation";
  campaignId: string;
  campaignTitle: string;
  amount: number;
  name: string;
  method: string;
  receiptId: string;
  createdAt: string;
}

export interface Pledge {
  type: "Loan pledge";
  campaignId: string;
  campaignTitle: string;
  amount: number;
  name: string;
  tenure: string;
  status: string;
  pledgeId: string;
  createdAt: string;
}

export interface SatisfactionRating {
  campaignId: string;
  campaignTitle: string;
  updateTitle: string;
  rating: string;
  createdAt: string;
}

export interface AiStatus {
  aiConfigured: boolean;
  model: string;
  badgeConfidenceThreshold: number;
  maxFileBytes: number;
  maxRequestBytes: number;
  acceptedFileTypes: string[];
  databaseReady: boolean;
}

export interface VerificationBadge {
  type: string;
  label: string;
  confidence: number;
  evidenceLabels: string[];
  publicSummary?: string;
  checkedAt?: string;
  aiAssisted?: boolean;
  trustNote?: string;
}

export interface PublicVerification {
  campaignId: string;
  badgeConfidenceThreshold: number;
  badges: VerificationBadge[];
  publicSummary: string;
}

export interface MatchResult {
  id?: string;
  summary: string;
  matches: {
    campaignId: string;
    score: number;
    reason: string;
    suggestedAction: string;
    trustFit: string;
  }[];
}

export interface NavigationChatResult {
  answer: string;
  suggestedRoutes: {
    label: string;
    path: string;
    reason: string;
  }[];
  quickReplies: string[];
  confidenceNote: string;
}

export interface VerificationResult {
  runId?: string;
  overallConfidence: number;
  recommendedStatus: string;
  suggestedBadges: {
    type: string;
    label: string;
    confidence: number;
    evidenceLabels: string[];
    reason: string;
  }[];
  missingItems: string[];
  riskFlags: string[];
  adminSummary: string;
  publicSummary: string;
  evidenceCitations: {
    label: string;
    supports: string;
    confidence: number;
  }[];
  humanReviewRecommended: boolean;
  publishedBadges?: VerificationBadge[];
}

export interface SurveyAnalysis {
  projectId?: string;
  analysisId?: string;
  summary: string;
  demandSignals: string[];
  repeatedObjections: string[];
  willingnessToPayClues: string[];
  segments: string[];
  recommendedProof: string[];
  campaignReadiness: string;
}

export interface CampaignAssistantResult {
  answer: string;
  keyPoints: string[];
  confidenceNote: string;
}

export interface OnboardingDraft {
  inviteCode?: string;
  contactEmail?: string;
  orgName?: string;
  legalType?: string;
  location?: string;
  panCheck?: boolean;
  signatoryCheck?: boolean;
  teamCheck?: boolean;
  referenceCheck?: boolean;
  pastWorkCheck?: boolean;
  videoCheck?: boolean;
  campaignTitle?: string;
  fundingNeed?: string;
  expectedImpact?: string;
}
