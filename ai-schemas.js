const BADGE_TYPES = Object.freeze([
  "legal_verified",
  "bank_verified",
  "signatory_checked",
  "past_work_reviewed",
  "references_checked",
  "evidence_reviewed",
]);

const BADGE_LABELS = Object.freeze({
  legal_verified: "Legal Verified",
  bank_verified: "Bank Verified",
  signatory_checked: "Signatory Checked",
  past_work_reviewed: "Past Work Reviewed",
  references_checked: "References Checked",
  evidence_reviewed: "Evidence Reviewed",
});

const verificationSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "overallConfidence",
    "recommendedStatus",
    "suggestedBadges",
    "missingItems",
    "riskFlags",
    "adminSummary",
    "publicSummary",
    "evidenceCitations",
    "humanReviewRecommended",
  ],
  properties: {
    overallConfidence: { type: "number", minimum: 0, maximum: 1 },
    recommendedStatus: {
      type: "string",
      enum: ["ready", "needs_clarification", "high_review_priority"],
    },
    suggestedBadges: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["type", "label", "confidence", "evidenceLabels", "reason"],
        properties: {
          type: { type: "string", enum: BADGE_TYPES },
          label: { type: "string" },
          confidence: { type: "number", minimum: 0, maximum: 1 },
          evidenceLabels: { type: "array", items: { type: "string" } },
          reason: { type: "string" },
        },
      },
    },
    missingItems: { type: "array", items: { type: "string" } },
    riskFlags: { type: "array", items: { type: "string" } },
    adminSummary: { type: "string" },
    publicSummary: { type: "string" },
    evidenceCitations: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["label", "supports", "confidence"],
        properties: {
          label: { type: "string" },
          supports: { type: "string" },
          confidence: { type: "number", minimum: 0, maximum: 1 },
        },
      },
    },
    humanReviewRecommended: { type: "boolean" },
  },
};

const matchSchema = {
  type: "object",
  additionalProperties: false,
  required: ["matches", "summary"],
  properties: {
    summary: { type: "string" },
    matches: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["campaignId", "score", "reason", "suggestedAction", "trustFit"],
        properties: {
          campaignId: { type: "string" },
          score: { type: "number", minimum: 0, maximum: 1 },
          reason: { type: "string" },
          suggestedAction: { type: "string" },
          trustFit: { type: "string" },
        },
      },
    },
  },
};

const surveySchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "demandSignals",
    "repeatedObjections",
    "willingnessToPayClues",
    "segments",
    "recommendedProof",
    "campaignReadiness",
    "summary",
  ],
  properties: {
    summary: { type: "string" },
    demandSignals: { type: "array", items: { type: "string" } },
    repeatedObjections: { type: "array", items: { type: "string" } },
    willingnessToPayClues: { type: "array", items: { type: "string" } },
    segments: { type: "array", items: { type: "string" } },
    recommendedProof: { type: "array", items: { type: "string" } },
    campaignReadiness: {
      type: "string",
      enum: ["not_ready", "needs_more_validation", "ready_for_fundraising"],
    },
  },
};

const campaignAssistantSchema = {
  type: "object",
  additionalProperties: false,
  required: ["answer", "keyPoints", "confidenceNote"],
  properties: {
    answer: { type: "string" },
    keyPoints: { type: "array", items: { type: "string" } },
    confidenceNote: { type: "string" },
  },
};

const navigationChatSchema = {
  type: "object",
  additionalProperties: false,
  required: ["answer", "suggestedRoutes", "quickReplies", "confidenceNote"],
  properties: {
    answer: { type: "string" },
    suggestedRoutes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["label", "path", "reason"],
        properties: {
          label: { type: "string" },
          path: {
            type: "string",
            enum: ["/", "/explore", "/campaigns/solar-hostels", "/fund", "/ngo", "/admin", "/market", "/trust"],
          },
          reason: { type: "string" },
        },
      },
    },
    quickReplies: { type: "array", items: { type: "string" } },
    confidenceNote: { type: "string" },
  },
};

module.exports = {
  BADGE_LABELS,
  BADGE_TYPES,
  schemas: {
    verification: verificationSchema,
    match: matchSchema,
    survey: surveySchema,
    campaignAssistant: campaignAssistantSchema,
    navigationChat: navigationChatSchema,
  },
};
