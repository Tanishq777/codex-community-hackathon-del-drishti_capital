const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const seedData = require("./data");
const { BADGE_LABELS, BADGE_TYPES, schemas } = require("./ai-schemas");

const ROOT = path.resolve(__dirname);
loadLocalEnv(path.join(ROOT, ".env"));
const CLIENT_DIST = path.join(ROOT, "dist");
const DATA_DIR = path.join(ROOT, "data");
const DB_PATH = path.join(DATA_DIR, "sahaaya.db");
const HOST = process.env.HOST || "";
const PORT = parsePort(process.env.PORT, 5173);
const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-5.4-mini";
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || "";
const BADGE_CONFIDENCE_THRESHOLD = 0.9;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_REQUEST_BYTES = 10 * 1024 * 1024;

const ALLOWED_UPLOADS = Object.freeze({
  ".txt": "text/plain",
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
});

const MIME_TYPES = Object.freeze({
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
});

const SECURITY_HEADERS = Object.freeze({
  "Content-Security-Policy":
    "default-src 'self'; connect-src 'self'; img-src 'self' data:; script-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
});

fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(DB_PATH);
initializeDatabase();

const server = http.createServer(async (request, response) => {
  try {
    if (request.url.startsWith("/api/")) {
      await handleApiRequest(request, response);
      return;
    }

    handleStaticRequest(request, response);
  } catch (error) {
    console.error(error);
    sendJson(response, error.statusCode || 500, {
      error: error.statusCode ? "request_failed" : "internal_error",
      message: error.statusCode ? error.message : "Something went wrong while processing the request.",
    });
  }
});

server.on("clientError", (_error, socket) => {
  socket.end("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
});

server.on("error", handleServerError);

if (HOST) {
  server.listen(PORT, HOST, logServerReady);
} else {
  server.listen(PORT, logServerReady);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

async function handleApiRequest(request, response) {
  const url = new URL(request.url, `http://${request.headers.host || `localhost:${PORT}`}`);
  const pathname = url.pathname;

  if (request.method === "GET" && pathname === "/api/ai/status") {
    sendJson(response, 200, {
      aiConfigured: Boolean(OPENAI_API_KEY),
      model: OPENAI_MODEL,
      badgeConfidenceThreshold: BADGE_CONFIDENCE_THRESHOLD,
      maxFileBytes: MAX_FILE_BYTES,
      maxRequestBytes: MAX_REQUEST_BYTES,
      acceptedFileTypes: Object.keys(ALLOWED_UPLOADS),
      databaseReady: Boolean(db),
    });
    return;
  }

  const verificationMatch = pathname.match(/^\/api\/campaigns\/([^/]+)\/verification$/);
  if (request.method === "GET" && verificationMatch) {
    sendJson(response, 200, getPublicVerification(verificationMatch[1]));
    return;
  }

  if (request.method === "POST" && pathname === "/api/ai/verify-ngo") {
    requireAiConfiguration(response) && await handleVerification(request, response);
    return;
  }

  if (request.method === "POST" && pathname === "/api/ai/match-campaigns") {
    requireAiConfiguration(response) && await handleCampaignMatching(request, response);
    return;
  }

  if (request.method === "POST" && pathname === "/api/ai/survey-analysis") {
    requireAiConfiguration(response) && await handleSurveyAnalysis(request, response);
    return;
  }

  if (request.method === "POST" && pathname === "/api/ai/campaign-assistant") {
    requireAiConfiguration(response) && await handleCampaignAssistant(request, response);
    return;
  }

  if (request.method === "POST" && pathname === "/api/ai/navigation-chat") {
    requireAiConfiguration(response) && await handleNavigationChat(request, response);
    return;
  }

  sendJson(response, 404, {
    error: "not_found",
    message: "API route not found.",
  });
}

async function handleVerification(request, response) {
  const body = await readJsonBody(request);
  const campaign = findCampaign(body.campaignId);
  const organization = findOrganization(body.organizationId, campaign);
  const evidenceFiles = validateEvidenceFiles(body.evidenceFiles || []);
  const requestedBadges = normalizeRequestedBadges(body.requestedBadges || BADGE_TYPES);

  if (!campaign || !organization) {
    sendJson(response, 400, {
      error: "invalid_input",
      message: "A valid organization and campaign are required.",
    });
    return;
  }

  const result = await callOpenAiJson({
    schemaName: "ngo_verification_result",
    schema: schemas.verification,
    feature: "ngo_verification",
    prompt: buildVerificationPrompt({ body, campaign, organization, evidenceFiles, requestedBadges }),
    evidenceFiles,
  });

  const runId = createId("ver");
  persistVerificationRun({ runId, body, result, campaign, organization, evidenceFiles });
  auditAiCall("ngo_verification", "success", sanitizeForAudit(body), result);
  sendJson(response, 200, {
    runId,
    ...result,
    publishedBadges: getPublicVerification(campaign.id).badges,
  });
}

async function handleCampaignMatching(request, response) {
  const body = await readJsonBody(request);
  const result = await callOpenAiJson({
    schemaName: "campaign_match_result",
    schema: schemas.match,
    feature: "donor_matching",
    prompt: buildMatchingPrompt(body),
    evidenceFiles: [],
  });

  const id = createId("match");
  db.prepare(
    "INSERT INTO impact_matches (id, preferences_json, result_json, created_at) VALUES (?, ?, ?, ?)",
  ).run(id, JSON.stringify(body.preferences || {}), JSON.stringify(result), now());
  auditAiCall("donor_matching", "success", sanitizeForAudit(body), result);
  sendJson(response, 200, { id, ...result });
}

async function handleSurveyAnalysis(request, response) {
  const body = await readJsonBody(request);
  const responses = Array.isArray(body.responses)
    ? body.responses.map((item) => String(item || "").trim()).filter(Boolean)
    : [];

  if (!responses.length) {
    sendJson(response, 400, {
      error: "invalid_input",
      message: "Add at least one survey response before running market intelligence.",
    });
    return;
  }

  const result = await callOpenAiJson({
    schemaName: "market_survey_analysis",
    schema: schemas.survey,
    feature: "survey_analysis",
    prompt: buildSurveyPrompt(body, responses),
    evidenceFiles: [],
  });

  const projectId = createId("survey");
  const analysisId = createId("analysis");
  db.prepare(
    "INSERT INTO survey_projects (id, title, campaign_id, created_at) VALUES (?, ?, ?, ?)",
  ).run(projectId, String(body.title || "Untitled survey"), body.campaignId || null, now());
  const insertResponse = db.prepare(
    "INSERT INTO survey_responses (project_id, response_text, created_at) VALUES (?, ?, ?)",
  );
  for (const responseText of responses) {
    insertResponse.run(projectId, responseText, now());
  }
  db.prepare(
    "INSERT INTO survey_analyses (id, project_id, result_json, created_at) VALUES (?, ?, ?, ?)",
  ).run(analysisId, projectId, JSON.stringify(result), now());
  auditAiCall("survey_analysis", "success", sanitizeForAudit(body), result);
  sendJson(response, 200, { projectId, analysisId, ...result });
}

async function handleCampaignAssistant(request, response) {
  const body = await readJsonBody(request);
  const campaign = findCampaign(body.campaignId);

  if (!campaign) {
    sendJson(response, 400, {
      error: "invalid_input",
      message: "A valid campaign is required.",
    });
    return;
  }

  const result = await callOpenAiJson({
    schemaName: "campaign_assistant_result",
    schema: schemas.campaignAssistant,
    feature: "campaign_assistant",
    prompt: buildCampaignAssistantPrompt({ body, campaign }),
    evidenceFiles: [],
  });

  auditAiCall("campaign_assistant", "success", sanitizeForAudit(body), result);
  sendJson(response, 200, result);
}

async function handleNavigationChat(request, response) {
  const body = await readJsonBody(request);
  const message = String(body.message || "").trim();

  if (!message) {
    sendJson(response, 400, {
      error: "invalid_input",
      message: "Ask the guide a question before sending.",
    });
    return;
  }

  const result = await callOpenAiJson({
    schemaName: "navigation_chat_result",
    schema: schemas.navigationChat,
    feature: "navigation_chat",
    prompt: buildNavigationChatPrompt(body),
    evidenceFiles: [],
  });

  auditAiCall("navigation_chat", "success", sanitizeForAudit(body), result);
  sendJson(response, 200, result);
}

function handleStaticRequest(request, response) {
  if (!["GET", "HEAD"].includes(request.method)) {
    sendText(response, 405, "Method not allowed", { Allow: "GET, HEAD" }, request.method);
    return;
  }

  let filePath;
  try {
    filePath = resolveRequestPath(request);
  } catch {
    sendText(response, 400, "Bad request", {}, request.method);
    return;
  }

  if (!filePath) {
    sendText(response, 403, "Forbidden", {}, request.method);
    return;
  }

  fs.stat(filePath, (statError, stats) => {
    if (statError || !stats.isFile()) {
      const fallbackPath = resolveSpaFallbackPath(request);
      if (fallbackPath) {
        streamStaticFile(fallbackPath, request, response, true);
        return;
      }

      sendText(response, 404, "Not found", {}, request.method);
      return;
    }

    streamStaticFile(filePath, request, response);
  });
}

function streamStaticFile(filePath, request, response, isSpaFallback = false) {
  fs.stat(filePath, (statError, stats) => {
    if (statError || !stats.isFile()) {
      sendText(response, 404, "Not found", {}, request.method);
      return;
    }

    const extension = path.extname(filePath).toLowerCase();
    response.writeHead(200, {
      ...SECURITY_HEADERS,
      "Cache-Control": extension === ".html" || isSpaFallback ? "no-store" : "public, max-age=300",
      "Content-Length": stats.size,
      "Content-Type": MIME_TYPES[extension] || "application/octet-stream",
    });

    if (request.method === "HEAD") {
      response.end();
      return;
    }

    fs.createReadStream(filePath).pipe(response);
  });
}

async function callOpenAiJson({ schemaName, schema, feature, prompt, evidenceFiles }) {
  const content = [{ type: "input_text", text: prompt }];
  for (const file of evidenceFiles) {
    if (file.mimeType.startsWith("image/")) {
      content.push({
        type: "input_image",
        image_url: `data:${file.mimeType};base64,${file.data}`,
      });
    } else {
      content.push({
        type: "input_file",
        filename: file.filename,
        file_data: `data:${file.mimeType};base64,${file.data}`,
      });
    }
  }

  const payload = {
    model: OPENAI_MODEL,
    input: [
      {
        role: "system",
        content:
        "You are Drishti Capital's trust intelligence layer. Analyze only the supplied evidence. Do not invent facts, document contents, beneficiaries, registrations, or outcomes. If evidence is incomplete, lower confidence and list missing items.",
      },
      {
        role: "user",
        content,
      },
    ],
    text: {
      format: {
        type: "json_schema",
        name: schemaName,
        strict: true,
        schema,
      },
    },
  };

  let openAiResponse;
  try {
    openAiResponse = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
  } catch (error) {
    auditAiCall(feature, "error", { schemaName }, { message: error.message });
    const apiError = new Error("OpenAI network request failed. Check server connectivity and try again.");
    apiError.statusCode = 502;
    throw apiError;
  }

  const responseJson = await openAiResponse.json().catch(() => ({}));
  if (!openAiResponse.ok) {
    auditAiCall(feature, "error", { schemaName }, responseJson);
    const message = responseJson.error?.message || "OpenAI request failed.";
    const error = new Error(message);
    error.statusCode = 502;
    throw error;
  }

  const outputText = extractOutputText(responseJson);
  if (!outputText) {
    auditAiCall(feature, "error", { schemaName }, responseJson);
    const error = new Error("OpenAI returned no structured output.");
    error.statusCode = 502;
    throw error;
  }

  try {
    return JSON.parse(outputText);
  } catch (error) {
    auditAiCall(feature, "error", { schemaName }, { outputText });
    error.statusCode = 502;
    error.message = "OpenAI returned invalid JSON.";
    throw error;
  }
}

function buildVerificationPrompt({ body, campaign, organization, evidenceFiles, requestedBadges }) {
  return [
    "Analyze NGO verification evidence and return JSON only.",
    `Organization: ${organization.name}`,
    `Organization status: ${organization.status || "unknown"}`,
    `Campaign: ${campaign.title}`,
    `Campaign location: ${campaign.location}`,
    `Requested badges: ${requestedBadges.join(", ")}`,
    `Reviewer notes: ${body.notes || "No notes supplied."}`,
    `Existing platform checks: ${(campaign.checks || []).join("; ")}`,
    `Evidence labels: ${evidenceFiles.map((file) => `${file.label} (${file.filename})`).join("; ") || "No evidence files."}`,
    "Badge rules: recommend a badge only if the supplied notes or files directly support it. Use confidence under 0.9 unless support is explicit and internally consistent. Cite evidence labels for every recommended badge.",
  ].join("\n");
}

function buildMatchingPrompt(body) {
  return JSON.stringify({
    task: "Rank campaigns for a donor using only supplied campaign data and donor preferences.",
    donorPreferences: body.preferences || {},
    donorActivity: body.activity || {},
    verification: body.verification || {},
    campaigns: seedData.campaigns,
    instructions:
      "Return ranked matches. Explanations must mention cause fit, proof sensitivity, geography, donation/loan comfort, or trust fit. Do not invent user history.",
  });
}

function buildSurveyPrompt(body, responses) {
  return JSON.stringify({
    task: "Analyze social enterprise market survey responses.",
    title: body.title || "Untitled survey",
    campaignId: body.campaignId || null,
    questions: body.questions || "",
    responses,
    campaign: findCampaign(body.campaignId) || null,
    instructions:
      "Extract demand signals, objections, willingness-to-pay clues, segments, and proof recommendations. If evidence is weak, say so.",
  });
}

function buildCampaignAssistantPrompt({ body, campaign }) {
  return JSON.stringify({
    task: "Answer a funder question using only supplied campaign facts and public verification context.",
    question: body.question || "Explain this campaign.",
    focus: body.focus || "general",
    campaign,
    verification: body.verification || {},
    instructions:
      "Keep the answer simple and short. Mention uncertainty and risk when relevant. Do not invent outcomes, documents, payments, guarantees, or legal conclusions. If the facts are insufficient, say what is missing.",
  });
}

function buildNavigationChatPrompt(body) {
  return JSON.stringify({
    task: "Help a Drishti Capital user navigate the React MVP.",
    currentPath: body.currentPath || "/",
    userMessage: body.message || "",
    recentHistory: Array.isArray(body.history) ? body.history.slice(-6) : [],
    availableRoutes: [
      {
        path: "/",
        label: "Home",
        useFor: "Overview, product demo starting point, trust pulse, and how the platform works.",
      },
      {
        path: "/explore",
        label: "Explore",
        useFor: "Campaign discovery, cause filters, campaign comparison, and AI donor matching.",
      },
      {
        path: "/campaigns/solar-hostels",
        label: "Campaign Trust Profile",
        useFor: "Example campaign detail page with story, money trail, proof, risk, updates, and campaign AI prompts.",
      },
      {
        path: "/fund",
        label: "Fund",
        useFor: "Demo donation receipt flow, social loan pledge flow, and live receipt preview.",
      },
      {
        path: "/ngo",
        label: "NGO Onboarding",
        useFor: "Invite-only organization onboarding, checks, draft saving, and admin-readiness guidance.",
      },
      {
        path: "/admin",
        label: "Admin Trust Desk",
        useFor: "Organization review queue, AI NGO verification, public badges, disbursement, and risk flags.",
      },
      {
        path: "/market",
        label: "Market Survey",
        useFor: "Survey-response analysis, demand signals, objections, segments, and readiness recommendations.",
      },
      {
        path: "/trust",
        label: "Trust Center",
        useFor: "Plain-language answers about NGO checks, money use, social-loan risk, and AI limits.",
      },
    ],
    instructions:
      "Answer in simple, short language. Recommend at most three routes. Only use paths from availableRoutes. Do not claim to process payments, approve NGOs, guarantee loans, or verify facts yourself. If the user asks for a removed activity page, explain that it is no longer visible and suggest Fund, Explore, or Trust depending on their need.",
  });
}

function persistVerificationRun({ runId, body, result, campaign, organization, evidenceFiles }) {
  const createdAt = now();
  db.prepare(
    "INSERT INTO ai_verification_runs (id, organization_id, campaign_id, model, overall_confidence, recommended_status, result_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  ).run(
    runId,
    organization.id,
    campaign.id,
    OPENAI_MODEL,
    result.overallConfidence,
    result.recommendedStatus,
    JSON.stringify(result),
    createdAt,
  );

  const insertEvidence = db.prepare(
    "INSERT INTO evidence_assets (source_run_id, campaign_id, organization_id, filename, mime_type, size_bytes, label, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  );
  for (const file of evidenceFiles) {
    insertEvidence.run(runId, campaign.id, organization.id, file.filename, file.mimeType, file.sizeBytes, file.label, createdAt);
  }

  const insertBadge = db.prepare(
    "INSERT INTO verification_badges (campaign_id, organization_id, badge_type, label, confidence, evidence_json, public_summary, is_public, source_run_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  );
  for (const badge of result.suggestedBadges || []) {
    const evidenceLabels = Array.isArray(badge.evidenceLabels) ? badge.evidenceLabels : [];
    const isPublic = badge.confidence >= BADGE_CONFIDENCE_THRESHOLD && evidenceLabels.length > 0;
    insertBadge.run(
      campaign.id,
      organization.id,
      badge.type,
      BADGE_LABELS[badge.type] || badge.label,
      badge.confidence,
      JSON.stringify(evidenceLabels),
      result.publicSummary,
      isPublic ? 1 : 0,
      runId,
      createdAt,
    );
  }
}

function getPublicVerification(campaignId) {
  const badges = db.prepare(
    "SELECT badge_type, label, confidence, evidence_json, public_summary, created_at FROM verification_badges WHERE campaign_id = ? AND is_public = 1 ORDER BY created_at DESC",
  ).all(campaignId);
  const deduped = [];
  const seen = new Set();
  for (const badge of badges) {
    if (seen.has(badge.badge_type)) continue;
    seen.add(badge.badge_type);
    deduped.push({
      type: badge.badge_type,
      label: badge.label,
      confidence: badge.confidence,
      evidenceLabels: parseJson(badge.evidence_json, []),
      publicSummary: badge.public_summary,
      checkedAt: badge.created_at,
      aiAssisted: true,
      trustNote: "AI-assisted verification based on supplied evidence; not a legal guarantee.",
    });
  }

  return {
    campaignId,
    badgeConfidenceThreshold: BADGE_CONFIDENCE_THRESHOLD,
    badges: deduped,
    publicSummary: deduped[0]?.publicSummary || "",
  };
}

function validateEvidenceFiles(files) {
  if (!Array.isArray(files)) return [];
  const normalized = [];
  let totalBytes = 0;

  for (const file of files) {
    const filename = path.basename(String(file.filename || "evidence.txt"));
    const extension = path.extname(filename).toLowerCase();
    const expectedMime = ALLOWED_UPLOADS[extension];
    const data = String(file.data || "").replace(/^data:[^;]+;base64,/, "");
    const sizeBytes = Buffer.byteLength(data, "base64");
    const mimeType = String(file.mimeType || expectedMime || "");

    if (!expectedMime || mimeType !== expectedMime) {
      const error = new Error(`Unsupported file type for ${filename}.`);
      error.statusCode = 400;
      throw error;
    }

    if (!data || sizeBytes <= 0 || sizeBytes > MAX_FILE_BYTES) {
      const error = new Error(`${filename} must be greater than 0 bytes and no larger than 5 MB.`);
      error.statusCode = 400;
      throw error;
    }

    totalBytes += sizeBytes;
    if (totalBytes > MAX_REQUEST_BYTES) {
      const error = new Error("Total evidence upload size cannot exceed 10 MB.");
      error.statusCode = 400;
      throw error;
    }

    normalized.push({
      filename,
      mimeType: expectedMime,
      sizeBytes,
      data,
      label: String(file.label || filename).slice(0, 120),
    });
  }

  return normalized;
}

function normalizeRequestedBadges(value) {
  return Array.isArray(value) ? value.filter((badge) => BADGE_TYPES.includes(badge)) : [];
}

function findCampaign(campaignId) {
  return seedData.campaigns.find((campaign) => campaign.id === campaignId);
}

function findOrganization(organizationId, campaign) {
  const organization = seedData.adminOrganizations.find((item) => item.id === organizationId);
  if (organization) return organization;
  if (campaign) {
    return {
      id: campaign.org.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      name: campaign.org,
      status: "Campaign organization",
    };
  }
  return null;
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    let bytes = 0;
    request.on("data", (chunk) => {
      bytes += chunk.length;
      if (bytes > MAX_REQUEST_BYTES) {
        reject(Object.assign(new Error("Request body exceeds 10 MB."), { statusCode: 413 }));
        request.destroy();
        return;
      }
      body += chunk;
    });
    request.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(Object.assign(new Error("Invalid JSON body."), { statusCode: 400 }));
      }
    });
    request.on("error", reject);
  });
}

function requireAiConfiguration(response) {
  if (OPENAI_API_KEY) return true;
  sendJson(response, 503, {
    error: "ai_not_configured",
    message: "Set OPENAI_API_KEY on the server to run real AI analysis. No AI output was generated.",
  });
  return false;
}

function extractOutputText(responseJson) {
  if (typeof responseJson.output_text === "string") return responseJson.output_text;
  for (const outputItem of responseJson.output || []) {
    for (const contentItem of outputItem.content || []) {
      if (contentItem.type === "output_text" && contentItem.text) return contentItem.text;
    }
  }
  return "";
}

function auditAiCall(feature, status, requestJson, responseJson) {
  db.prepare(
    "INSERT INTO ai_audit_log (feature, status, request_json, response_json, error_message, created_at) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(
    feature,
    status,
    JSON.stringify(requestJson || {}),
    JSON.stringify(responseJson || {}),
    status === "error" ? responseJson?.error?.message || responseJson?.message || "AI error" : null,
    now(),
  );
}

function sanitizeForAudit(value) {
  const clone = parseJson(JSON.stringify(value), {});
  if (Array.isArray(clone.evidenceFiles)) {
    clone.evidenceFiles = clone.evidenceFiles.map((file) => ({
      filename: file.filename,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
      label: file.label,
    }));
  }
  return clone;
}

function initializeDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS ai_verification_runs (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL,
      campaign_id TEXT NOT NULL,
      model TEXT NOT NULL,
      overall_confidence REAL NOT NULL,
      recommended_status TEXT NOT NULL,
      result_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS verification_badges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id TEXT NOT NULL,
      organization_id TEXT NOT NULL,
      badge_type TEXT NOT NULL,
      label TEXT NOT NULL,
      confidence REAL NOT NULL,
      evidence_json TEXT NOT NULL,
      public_summary TEXT NOT NULL,
      is_public INTEGER NOT NULL,
      source_run_id TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS evidence_assets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_run_id TEXT NOT NULL,
      campaign_id TEXT NOT NULL,
      organization_id TEXT NOT NULL,
      filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      label TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS impact_matches (
      id TEXT PRIMARY KEY,
      preferences_json TEXT NOT NULL,
      result_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS survey_projects (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      campaign_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS survey_responses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id TEXT NOT NULL,
      response_text TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS survey_analyses (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      result_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      feature TEXT NOT NULL,
      status TEXT NOT NULL,
      request_json TEXT,
      response_json TEXT,
      error_message TEXT,
      created_at TEXT NOT NULL
    );
  `);
}

function resolveRequestPath(request) {
  const requestUrl = new URL(request.url, `http://${request.headers.host || `localhost:${PORT}`}`);
  const pathname = decodeURIComponent(requestUrl.pathname);
  const normalizedPath = pathname === "/" ? "/index.html" : pathname;
  const staticRoot = getStaticRoot();
  const filePath = path.resolve(staticRoot, `.${normalizedPath}`);
  const relativePath = path.relative(staticRoot, filePath);
  const isInsideRoot = !relativePath.startsWith("..") && !path.isAbsolute(relativePath);

  return isInsideRoot ? filePath : null;
}

function resolveSpaFallbackPath(request) {
  if (!["GET", "HEAD"].includes(request.method)) return null;

  const requestUrl = new URL(request.url, `http://${request.headers.host || `localhost:${PORT}`}`);
  const pathname = decodeURIComponent(requestUrl.pathname);
  if (path.extname(pathname)) return null;

  const indexPath = path.join(getStaticRoot(), "index.html");
  return fs.existsSync(indexPath) ? indexPath : null;
}

function getStaticRoot() {
  return fs.existsSync(path.join(CLIENT_DIST, "index.html")) ? CLIENT_DIST : ROOT;
}

function sendJson(response, statusCode, payload) {
  const body = Buffer.from(JSON.stringify(payload));
  response.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    "Cache-Control": "no-store",
    "Content-Length": body.length,
    "Content-Type": "application/json; charset=utf-8",
  });
  response.end(body);
}

function sendText(response, statusCode, message, headers = {}, method = "GET") {
  const body = Buffer.from(message);
  response.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    ...headers,
    "Content-Length": method === "HEAD" ? 0 : body.length,
    "Content-Type": "text/plain; charset=utf-8",
  });
  response.end(method === "HEAD" ? undefined : body);
}

function parsePort(value, fallback) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 && parsed < 65536 ? parsed : fallback;
}

function loadLocalEnv(envPath) {
  if (!fs.existsSync(envPath)) return;

  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex === -1) continue;

    const key = trimmed.slice(0, separatorIndex).trim();
    let value = trimmed.slice(separatorIndex + 1).trim();
    if (!key || process.env[key]) continue;

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    process.env[key] = value;
  }
}

function parseJson(value, fallback) {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function createId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function now() {
  return new Date().toISOString();
}

function logServerReady() {
  const address = server.address();
  const displayHost = typeof address === "object" && address?.address && address.address !== "::"
    ? address.address
    : "localhost";
  console.log(`Drishti Capital MVP is running at http://${displayHost}:${PORT}`);
  console.log(`AI configured: ${OPENAI_API_KEY ? "yes" : "no"} | Model: ${OPENAI_MODEL}`);
}

function handleServerError(error) {
  if (error.code === "EADDRINUSE") {
    console.error(`Port ${PORT} is already in use. Set PORT=another_port and retry.`);
    process.exit(1);
  }

  if (error.code === "EACCES") {
    console.error(`Permission denied while opening port ${PORT}. Try a different PORT or run from your own terminal.`);
    process.exit(1);
  }

  throw error;
}

function shutdown() {
  db.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 3000).unref();
}
