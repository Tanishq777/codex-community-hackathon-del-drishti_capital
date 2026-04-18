if (typeof document === "undefined") {
  console.info(
    [
      "app.js is the browser script for this prototype, so it must run in a browser.",
      "",
      "Start the app with:",
      "  node server.js",
      "",
      "Then open:",
      "  http://localhost:5173",
    ].join("\n"),
  );

  if (typeof process !== "undefined") {
    process.exitCode = 0;
  }
} else {
  (() => {
    "use strict";

    const seedData = window.SAHAAYA_SEED_DATA || {};

    const APP_CONFIG = Object.freeze({
      defaultCampaignId: "solar-hostels",
      defaultCause: "all",
      minDonationAmount: 100,
      minLoanAmount: 1000,
      maxJournalItems: 8,
      asyncDelayMs: 650,
      badgeConfidenceThreshold: 0.9,
      maxFileBytesFallback: 5 * 1024 * 1024,
      maxRequestBytesFallback: 10 * 1024 * 1024,
    });

    const STORAGE_KEYS = Object.freeze({
      contributions: "drishti_contributions",
      pledges: "drishti_pledges",
      satisfaction: "drishti_satisfaction",
      onboarding: "drishti_onboarding",
      adminOrganizations: "drishti_admin_orgs",
    });

    const ADMIN_REQUIRED_CHECKS = Object.freeze([
      "panCheck",
      "signatoryCheck",
      "teamCheck",
      "referenceCheck",
      "pastWorkCheck",
      "videoCheck",
    ]);

    const BADGE_LABELS = Object.freeze({
      legal_verified: "Legal Verified",
      bank_verified: "Bank Verified",
      signatory_checked: "Signatory Checked",
      past_work_reviewed: "Past Work Reviewed",
      references_checked: "References Checked",
      evidence_reviewed: "Evidence Reviewed",
    });

    const campaigns = Array.isArray(seedData.campaigns) ? seedData.campaigns : [];
    const adminOrganizations = Array.isArray(seedData.adminOrganizations)
      ? seedData.adminOrganizations
      : [];
    const defaultCampaignId = campaigns.some((campaign) => campaign.id === APP_CONFIG.defaultCampaignId)
      ? APP_CONFIG.defaultCampaignId
      : campaigns[0]?.id || "";

    const state = {
      selectedCause: APP_CONFIG.defaultCause,
      selectedCampaignId: defaultCampaignId,
      onboardingStep: 0,
      contributions: readStorage(STORAGE_KEYS.contributions, []),
      pledges: readStorage(STORAGE_KEYS.pledges, []),
      satisfaction: readStorage(STORAGE_KEYS.satisfaction, []),
      onboarding: readStorage(STORAGE_KEYS.onboarding, {}),
      adminOrganizations: readStorage(STORAGE_KEYS.adminOrganizations, cloneData(adminOrganizations)),
      aiStatus: null,
      aiStatusError: "",
      verifications: {},
    };

    const currency = new Intl.NumberFormat("en-IN");

    document.addEventListener("DOMContentLoaded", initApp);

    function initApp() {
      setupNavigation();
      setupFilters();
      renderCampaigns();
      renderCampaignDetail();
      hydrateFundingSelects();
      hydrateAiSelects();
      setupDonationFlow();
      setupLoanFlow();
      setupImpactMatching();
      setupJournalDigest();
      setupVerificationCopilot();
      setupSurveyAnalysis();
      setupOnboarding();
      renderJournal();
      renderAdminQueue();
      setupAiTrustLayer();
    }

    function readStorage(key, fallback) {
      try {
        const value = localStorage.getItem(key);
        return value ? JSON.parse(value) : cloneData(fallback);
      } catch {
        return cloneData(fallback);
      }
    }

    function writeStorage(key, value) {
      localStorage.setItem(key, JSON.stringify(value));
    }

    function cloneData(value) {
      return JSON.parse(JSON.stringify(value));
    }

    function inr(amount) {
      return `INR ${currency.format(Number(amount) || 0)}`;
    }

    function escapeHtml(value) {
      const lookup = {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      };

      return String(value ?? "").replace(/[&<>"']/g, (character) => lookup[character]);
    }

    function escapeAttribute(value) {
      return escapeHtml(value).replace(/`/g, "&#96;");
    }

    function cleanText(value, fallback, maxLength = 120) {
      const text = String(value || fallback || "")
        .trim()
        .replace(/\s+/g, " ");

      return text.slice(0, maxLength);
    }

    function cssToken(value) {
      return String(value || "")
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, "-");
    }

    function parseAmount(value) {
      return Number(String(value || "").replace(/[^\d]/g, ""));
    }

    function clampProgress(value) {
      return Math.max(0, Math.min(Math.round(value), 100));
    }

    function percent(value) {
      return `${Math.round((Number(value) || 0) * 100)}%`;
    }

    function getCampaign(id = state.selectedCampaignId) {
      return campaigns.find((campaign) => campaign.id === id) || campaigns[0];
    }

    function getCampaignProgress(campaign) {
      if (!campaign?.target) return 0;
      return clampProgress((campaign.raised / campaign.target) * 100);
    }

    function setFormMessage(element, message, isError = false) {
      if (!element) return;
      element.textContent = message;
      element.classList.toggle("error", isError);
    }

    function setSubmitState(button, isBusy, busyText, readyText) {
      if (!button) return;
      button.disabled = isBusy;
      button.textContent = isBusy ? busyText : readyText;
    }

    function setupNavigation() {
      const navShell = document.querySelector(".nav-shell");
      const toggle = document.querySelector(".nav-toggle");
      if (!navShell || !toggle) return;

      toggle.addEventListener("click", () => {
        const isOpen = navShell.classList.toggle("open");
        toggle.setAttribute("aria-expanded", String(isOpen));
      });

      document.querySelectorAll(".nav-links a").forEach((link) => {
        link.addEventListener("click", () => {
          navShell.classList.remove("open");
          toggle.setAttribute("aria-expanded", "false");
        });
      });
    }

    function setupFilters() {
      document.querySelectorAll(".filter-chip").forEach((button) => {
        button.addEventListener("click", () => {
          state.selectedCause = button.dataset.cause || APP_CONFIG.defaultCause;
          document.querySelectorAll(".filter-chip").forEach((chip) => chip.classList.remove("active"));
          button.classList.add("active");
          renderCampaigns();
        });
      });
    }

    function renderCampaigns() {
      const grid = document.querySelector("#campaignGrid");
      if (!grid) return;

      const visibleCampaigns = campaigns.filter(
        (campaign) => state.selectedCause === "all" || campaign.cause === state.selectedCause,
      );

      if (!visibleCampaigns.length) {
        grid.innerHTML = `
          <article class="empty-state">
            <strong>No verified campaigns found</strong>
            <p>Try another cause filter or add more approved campaigns through the admin workflow.</p>
          </article>
        `;
        return;
      }

      grid.innerHTML = visibleCampaigns.map(renderCampaignCard).join("");

      grid.querySelectorAll("[data-select-campaign]").forEach((button) => {
        button.addEventListener("click", () => {
          state.selectedCampaignId = button.dataset.selectCampaign;
          renderCampaignDetail();
          hydrateFundingSelects();
          document.querySelector("#campaign")?.scrollIntoView({ behavior: "smooth" });
        });
      });
    }

    function renderCampaignCard(campaign) {
      const progress = getCampaignProgress(campaign);
      const typeBadges = campaign.type
        .map((type) => `<span class="type-badge">${escapeHtml(type)}</span>`)
        .join("");

      return `
        <article class="campaign-card reveal">
          <div class="campaign-art ${escapeAttribute(cssToken(campaign.cause))}">
            <div class="card-tags">
              <span class="type-badge">${escapeHtml(campaign.cause)}</span>
              ${typeBadges}
            </div>
          </div>
          <div class="campaign-body">
            <h3>${escapeHtml(campaign.title)}</h3>
            <p>${escapeHtml(campaign.summary)}</p>
            <div class="campaign-meta">
              <span>${escapeHtml(campaign.org)}</span>
              <span>${escapeHtml(campaign.location)}</span>
              <span>${escapeHtml(campaign.urgency)}</span>
            </div>
            ${renderVerificationBadges(campaign, "compact")}
            <div class="progress-wrap">
              <div class="progress-label">
                <span>${inr(campaign.raised)} raised</span>
                <span>${progress}%</span>
              </div>
              <div class="progress-bar" aria-label="${progress}% funded">
                <span style="width: ${progress}%"></span>
              </div>
            </div>
            <div class="card-actions">
              <button class="mini-button active" type="button" data-select-campaign="${escapeAttribute(campaign.id)}">View trust profile</button>
              <a class="mini-button" href="#fund">Fund now</a>
            </div>
          </div>
        </article>
      `;
    }

    function renderCampaignDetail() {
      const container = document.querySelector("#campaignDetail");
      const campaign = getCampaign();
      if (!container) return;

      if (!campaign) {
        container.innerHTML = `
          <article class="empty-state">
            <strong>No campaign selected</strong>
            <p>Add campaign seed data or connect the backend campaign API.</p>
          </article>
        `;
        return;
      }

      const progress = getCampaignProgress(campaign);
      const verification = getCampaignVerification(campaign.id);
      const publicSummary = verification.publicSummary
        ? `<p class="ai-public-summary">${escapeHtml(verification.publicSummary)}</p>`
        : `<p class="ai-public-summary muted">No AI-assisted public badge has passed the 90% evidence threshold yet.</p>`;
      const loanNote = campaign.loan
        ? `
          <div class="detail-card">
            <span class="eyebrow">Loan note</span>
            <h3>${escapeHtml(campaign.loan.interest)} social loan</h3>
            <p>Tenure: ${escapeHtml(campaign.loan.tenure)}</p>
            <p>${escapeHtml(campaign.loan.risk)}</p>
          </div>
        `
        : `
          <div class="detail-card">
            <span class="eyebrow">Loan note</span>
            <h3>Donation-only campaign</h3>
            <p>This campaign is not currently accepting public loan pledges.</p>
          </div>
        `;

      container.innerHTML = `
        <div class="detail-card hero-detail">
          <div class="status-row">
            <span class="status-badge">Verified organization</span>
            <span class="type-badge">${escapeHtml(campaign.cause)}</span>
            ${campaign.type.map((type) => `<span class="type-badge">${escapeHtml(type)}</span>`).join("")}
          </div>
          <h2>${escapeHtml(campaign.title)}</h2>
          <p>${escapeHtml(campaign.summary)}</p>
          ${renderVerificationBadges(campaign, "detail")}
          ${publicSummary}
          <div class="detail-grid-mini">
            <div class="mini-stat"><strong>${progress}%</strong><span>funded</span></div>
            <div class="mini-stat"><strong>${escapeHtml(campaign.donors)}</strong><span>donors</span></div>
            <div class="mini-stat"><strong>${escapeHtml(campaign.lenders)}</strong><span>loan pledges</span></div>
            <div class="mini-stat"><strong>${escapeHtml(campaign.urgency)}</strong><span>urgency</span></div>
          </div>
        </div>

        <div class="detail-card">
          <span class="eyebrow">Problem and solution</span>
          <h3>${escapeHtml(campaign.org)}</h3>
          <p><strong>Problem:</strong> ${escapeHtml(campaign.problem)}</p>
          <p><strong>Solution:</strong> ${escapeHtml(campaign.solution)}</p>
          <p><strong>Expected impact:</strong> ${escapeHtml(campaign.impact)}</p>
        </div>

        <div class="detail-card">
          <span class="eyebrow">Where your money goes</span>
          <h3>Usage ledger</h3>
          <div class="ledger-list">
            ${campaign.usage
              .map(([label, amount]) => `<div class="ledger-item"><span>${escapeHtml(label)}</span><strong>${inr(amount)}</strong></div>`)
              .join("")}
          </div>
        </div>

        <div class="detail-card">
          <span class="eyebrow">Verification packet</span>
          <h3>Background checks completed</h3>
          <ul class="verification-list">
            ${campaign.checks.map((check) => `<li>${escapeHtml(check)}</li>`).join("")}
          </ul>
        </div>

        <div class="detail-card">
          <span class="eyebrow">Milestone timeline</span>
          <h3>Proof plan</h3>
          <div class="timeline-list">
            ${campaign.timeline.map((item) => `<div class="timeline-item">${escapeHtml(item)}</div>`).join("")}
          </div>
        </div>

        ${loanNote}

        <div class="detail-card">
          <span class="eyebrow">Verified updates</span>
          <h3>Evidence timeline</h3>
          <div class="update-list">
            ${campaign.updates.map((update, index) => renderUpdate(campaign, update, index)).join("")}
          </div>
        </div>
      `;

      container.querySelectorAll("[data-satisfaction-rating]").forEach((button) => {
        button.addEventListener("click", saveSatisfactionRating);
      });
    }

    function renderVerificationBadges(campaign, mode = "compact") {
      const verification = getCampaignVerification(campaign.id);
      const badges = verification.badges || [];
      if (!badges.length) return "";

      return `
        <div class="ai-badge-strip ${escapeAttribute(mode)}" aria-label="AI-assisted verification badges">
          ${badges.map(renderVerificationBadge).join("")}
        </div>
      `;
    }

    function renderVerificationBadge(badge) {
      const evidence = Array.isArray(badge.evidenceLabels) ? badge.evidenceLabels : [];
      const checkedAt = badge.checkedAt ? new Date(badge.checkedAt).toLocaleDateString("en-IN") : "recently";

      return `
        <details class="ai-badge">
          <summary>
            <span>${escapeHtml(BADGE_LABELS[badge.type] || badge.label)}</span>
            <small>${percent(badge.confidence)}</small>
          </summary>
          <div class="ai-badge-popover">
            <strong>AI-assisted verification</strong>
            <p>Confidence: ${percent(badge.confidence)}. Last checked: ${escapeHtml(checkedAt)}.</p>
            <p>Supporting evidence: ${evidence.map(escapeHtml).join(", ") || "Evidence labels withheld publicly."}</p>
            <p>${escapeHtml(badge.trustNote || "AI-assisted verification based on supplied evidence; not a legal guarantee.")}</p>
          </div>
        </details>
      `;
    }

    function getCampaignVerification(campaignId) {
      return state.verifications[campaignId] || {
        campaignId,
        badgeConfidenceThreshold: APP_CONFIG.badgeConfidenceThreshold,
        badges: [],
        publicSummary: "",
      };
    }

    function renderUpdate(campaign, update, index) {
      return `
        <article class="update-item">
          <strong>${escapeHtml(update.title)}</strong>
          <p>${escapeHtml(update.date)}: ${escapeHtml(update.body)}</p>
          <span class="status-badge">Evidence: ${escapeHtml(update.evidence)}</span>
          <div class="satisfaction-row" aria-label="Rate update satisfaction">
            <button class="mini-button" type="button" data-satisfaction-campaign="${escapeAttribute(campaign.id)}" data-satisfaction-index="${index}" data-satisfaction-rating="Clear">Clear</button>
            <button class="mini-button" type="button" data-satisfaction-campaign="${escapeAttribute(campaign.id)}" data-satisfaction-index="${index}" data-satisfaction-rating="Helpful">Helpful</button>
            <button class="mini-button" type="button" data-satisfaction-campaign="${escapeAttribute(campaign.id)}" data-satisfaction-index="${index}" data-satisfaction-rating="Very reassuring">Very reassuring</button>
          </div>
        </article>
      `;
    }

    function saveSatisfactionRating(event) {
      const button = event.currentTarget;
      const campaignForRating = getCampaign(button.dataset.satisfactionCampaign);
      const update = campaignForRating?.updates[Number(button.dataset.satisfactionIndex)];
      if (!campaignForRating || !update) return;

      state.satisfaction.unshift({
        campaignId: campaignForRating.id,
        campaignTitle: campaignForRating.title,
        updateTitle: update.title,
        rating: button.dataset.satisfactionRating,
        createdAt: new Date().toLocaleString("en-IN"),
      });

      writeStorage(STORAGE_KEYS.satisfaction, state.satisfaction);
      renderJournal();
      button.textContent = "Saved";
    }

    function hydrateFundingSelects() {
      const donationSelect = document.querySelector("#donationCampaign");
      const loanSelect = document.querySelector("#loanCampaign");
      if (!donationSelect || !loanSelect) return;

      const donationCampaigns = campaigns.filter((campaign) => campaign.type.includes("Donate"));
      const loanCampaigns = campaigns.filter((campaign) => campaign.type.includes("Lend"));

      donationSelect.innerHTML = donationCampaigns
        .map((campaign) => `<option value="${escapeAttribute(campaign.id)}">${escapeHtml(campaign.title)}</option>`)
        .join("");
      loanSelect.innerHTML = loanCampaigns
        .map((campaign) => `<option value="${escapeAttribute(campaign.id)}">${escapeHtml(campaign.title)}</option>`)
        .join("");

      if (donationCampaigns.some((campaign) => campaign.id === state.selectedCampaignId)) {
        donationSelect.value = state.selectedCampaignId;
      }

      if (loanCampaigns.some((campaign) => campaign.id === state.selectedCampaignId)) {
        loanSelect.value = state.selectedCampaignId;
      }
    }

    function hydrateAiSelects() {
      const verificationOrg = document.querySelector("#verificationOrg");
      const verificationCampaign = document.querySelector("#verificationCampaign");
      const surveyCampaign = document.querySelector("#surveyCampaign");

      if (verificationOrg) {
        verificationOrg.innerHTML = getOrganizationOptions()
          .map((org) => `<option value="${escapeAttribute(org.id)}">${escapeHtml(org.name)}</option>`)
          .join("");
      }

      const campaignOptions = campaigns
        .map((campaign) => `<option value="${escapeAttribute(campaign.id)}">${escapeHtml(campaign.title)}</option>`)
        .join("");

      if (verificationCampaign) {
        verificationCampaign.innerHTML = campaignOptions;
        verificationCampaign.value = state.selectedCampaignId;
      }

      if (surveyCampaign) {
        surveyCampaign.innerHTML = campaignOptions;
        surveyCampaign.value = state.selectedCampaignId;
      }
    }

    function getOrganizationOptions() {
      const seen = new Set();
      const options = [];
      const addOrg = (id, name) => {
        const safeName = cleanText(name, "", 120);
        if (!safeName || seen.has(safeName.toLowerCase())) return;
        seen.add(safeName.toLowerCase());
        options.push({ id: id || cssToken(safeName), name: safeName });
      };

      state.adminOrganizations.forEach((org) => addOrg(org.id, org.name));
      campaigns.forEach((campaign) => addOrg(cssToken(campaign.org), campaign.org));
      return options;
    }

    function setupDonationFlow() {
      const form = document.querySelector("#donationForm");
      const amountInput = document.querySelector("#donationAmount");
      const message = document.querySelector("#donationMessage");
      if (!form || !amountInput || !message) return;

      document.querySelectorAll(".amount-grid button").forEach((button) => {
        button.addEventListener("click", () => {
          document.querySelectorAll(".amount-grid button").forEach((item) => item.classList.remove("active"));
          button.classList.add("active");
          amountInput.value = button.dataset.amount;
        });
      });

      form.addEventListener("submit", (event) => {
        event.preventDefault();
        if (form.dataset.busy === "true") return;

        const button = form.querySelector("button[type='submit']");
        const campaign = getCampaign(form.campaign.value);
        const amount = parseAmount(amountInput.value);
        const donorName = cleanText(form.donorName.value, "Anonymous supporter", 80);
        const payment = new FormData(form).get("payment");

        if (!campaign) {
          setFormMessage(message, "Please choose a verified campaign.", true);
          return;
        }

        if (!amount || amount < APP_CONFIG.minDonationAmount) {
          setFormMessage(message, `Please enter a donation amount of at least ${inr(APP_CONFIG.minDonationAmount)}.`, true);
          return;
        }

        form.dataset.busy = "true";
        setSubmitState(button, true, "Creating receipt...", "Create impact receipt");

        window.setTimeout(() => {
          state.contributions.unshift({
            type: "Donation",
            campaignId: campaign.id,
            campaignTitle: campaign.title,
            amount,
            name: donorName,
            method: payment,
            receiptId: `DON-${Date.now().toString().slice(-6)}`,
            createdAt: new Date().toLocaleString("en-IN"),
          });
          writeStorage(STORAGE_KEYS.contributions, state.contributions);
          setFormMessage(message, `Receipt created for ${donorName}: ${inr(amount)} via ${payment}.`);
          form.dataset.busy = "false";
          setSubmitState(button, false, "Creating receipt...", "Create impact receipt");
          form.reset();
          amountInput.value = "";
          document.querySelectorAll(".amount-grid button").forEach((item) => item.classList.remove("active"));
          hydrateFundingSelects();
          renderJournal();
        }, APP_CONFIG.asyncDelayMs);
      });
    }

    function setupLoanFlow() {
      const form = document.querySelector("#loanForm");
      const message = document.querySelector("#loanMessage");
      const riskAccept = document.querySelector("#riskAccept");
      if (!form || !message || !riskAccept) return;

      form.addEventListener("submit", (event) => {
        event.preventDefault();
        if (form.dataset.busy === "true") return;

        const button = form.querySelector("button[type='submit']");
        const campaign = getCampaign(form.campaign.value);
        const amount = parseAmount(form.loanAmount.value);
        const lenderName = cleanText(form.lenderName.value, "Anonymous lender", 80);

        if (!campaign?.type.includes("Lend")) {
          setFormMessage(message, "Please choose a campaign that accepts loan pledges.", true);
          return;
        }

        if (!amount || amount < APP_CONFIG.minLoanAmount) {
          setFormMessage(message, `Please enter a loan pledge of at least ${inr(APP_CONFIG.minLoanAmount)}.`, true);
          return;
        }

        if (!riskAccept.checked) {
          setFormMessage(message, "Please accept the repayment-risk disclosure before pledging.", true);
          return;
        }

        form.dataset.busy = "true";
        setSubmitState(button, true, "Submitting pledge...", "Submit loan pledge");

        window.setTimeout(() => {
          state.pledges.unshift({
            type: "Loan pledge",
            campaignId: campaign.id,
            campaignTitle: campaign.title,
            amount,
            name: lenderName,
            tenure: form.tenure.value,
            status: "Partner/manual review",
            pledgeId: `LOAN-${Date.now().toString().slice(-6)}`,
            createdAt: new Date().toLocaleString("en-IN"),
          });
          writeStorage(STORAGE_KEYS.pledges, state.pledges);
          setFormMessage(message, `${inr(amount)} pledge submitted for compliant partner review.`);
          form.dataset.busy = "false";
          setSubmitState(button, false, "Submitting pledge...", "Submit loan pledge");
          form.reset();
          hydrateFundingSelects();
          renderJournal();
        }, APP_CONFIG.asyncDelayMs);
      });
    }

    function renderJournal() {
      const feed = document.querySelector("#journalFeed");
      if (!feed) return;

      const items = [
        ...state.contributions.map((item) => ({ ...item, kind: "contribution" })),
        ...state.pledges.map((item) => ({ ...item, kind: "pledge" })),
        ...state.satisfaction.map((item) => ({ ...item, kind: "satisfaction" })),
      ].slice(0, APP_CONFIG.maxJournalItems);

      if (!items.length) {
        feed.innerHTML = `
          <article class="journal-item">
            <strong>No personal activity yet</strong>
            <p>Complete a donation, pledge a loan, or rate an update to start your impact journal.</p>
          </article>
          <article class="journal-item">
            <strong>Sample milestone</strong>
            <p>When a campaign posts evidence, funders see the update here and can rate whether it felt reassuring.</p>
          </article>
        `;
        return;
      }

      feed.innerHTML = items.map(renderJournalItem).join("");
    }

    function renderJournalItem(item) {
      if (item.kind === "satisfaction") {
        return `
          <article class="journal-item">
            <strong>${escapeHtml(item.rating)} update rating</strong>
            <p>${escapeHtml(item.updateTitle)} for ${escapeHtml(item.campaignTitle)}. Saved ${escapeHtml(item.createdAt)}.</p>
          </article>
        `;
      }

      const detail = item.method
        ? `Paid via ${item.method}.`
        : `Status: ${item.status}.`;

      return `
        <article class="journal-item">
          <strong>${escapeHtml(item.type)}: ${inr(item.amount)}</strong>
          <p>${escapeHtml(item.campaignTitle)} by ${escapeHtml(item.name)}. ${escapeHtml(detail)} ${escapeHtml(item.createdAt)}</p>
          <span class="status-badge">${escapeHtml(item.receiptId || item.pledgeId)}</span>
        </article>
      `;
    }

    async function setupAiTrustLayer() {
      await Promise.all([loadAiStatus(), loadPublicVerifications()]);
      updateAiStatusSummary();
    }

    async function loadAiStatus() {
      try {
        state.aiStatus = await apiJson("/api/ai/status");
        state.aiStatusError = "";
      } catch (error) {
        state.aiStatus = null;
        state.aiStatusError = error.message || "Start the Node server to use AI features.";
      }
      updateAiStatusSummary();
    }

    async function loadPublicVerifications() {
      await Promise.all(campaigns.map((campaign) => refreshCampaignVerification(campaign.id, false)));
      renderCampaigns();
      renderCampaignDetail();
    }

    async function refreshCampaignVerification(campaignId, shouldRender = true) {
      try {
        state.verifications[campaignId] = await apiJson(`/api/campaigns/${encodeURIComponent(campaignId)}/verification`);
      } catch {
        state.verifications[campaignId] = getCampaignVerification(campaignId);
      }

      if (shouldRender) {
        renderCampaigns();
        renderCampaignDetail();
      }
    }

    function updateAiStatusSummary() {
      const target = document.querySelector("#aiStatusSummary");
      if (!target) return;

      if (state.aiStatusError) {
        target.textContent = `${state.aiStatusError} AI features need the local Node server and a server-side OPENAI_API_KEY.`;
        target.classList.add("error");
        return;
      }

      if (!state.aiStatus) {
        target.textContent = "Checking AI configuration...";
        target.classList.remove("error");
        return;
      }

      if (!state.aiStatus.aiConfigured) {
        target.textContent = `AI is not configured yet. Set OPENAI_API_KEY on the server to run real analysis; no fake AI output is shown. Public badges require ${percent(state.aiStatus.badgeConfidenceThreshold)} confidence plus evidence citations.`;
        target.classList.add("error");
        return;
      }

      target.textContent = `AI is configured with ${state.aiStatus.model}. Public badges publish only at ${percent(state.aiStatus.badgeConfidenceThreshold)}+ confidence with supporting evidence citations.`;
      target.classList.remove("error");
    }

    function setupImpactMatching() {
      const form = document.querySelector("#matchForm");
      const message = document.querySelector("#matchMessage");
      const results = document.querySelector("#matchResults");
      if (!form || !message || !results) return;

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (form.dataset.busy === "true") return;
        if (!ensureAiConfigured(message)) return;

        const button = form.querySelector("button[type='submit']");
        const preferences = {
          causes: collectSelectedValues(form, "causes"),
          givingStyle: form.givingStyle.value,
          locationPreference: cleanText(form.locationPreference.value, "No location preference", 120),
          fundingComfort: form.fundingComfort.value,
          proofSensitivity: form.proofSensitivity.value,
        };

        form.dataset.busy = "true";
        setSubmitState(button, true, "Matching with evidence...", "Run AI match");
        setFormMessage(message, "Analyzing your values against campaign facts and trust signals.");

        try {
          const result = await apiJson("/api/ai/match-campaigns", {
            method: "POST",
            body: JSON.stringify({
              preferences,
              activity: buildDonorActivity(),
              verification: state.verifications,
            }),
          });
          renderMatchResults(result, results);
          setFormMessage(message, result.summary || "AI match complete.");
        } catch (error) {
          renderAiError(results, error);
          setFormMessage(message, error.message, true);
        } finally {
          form.dataset.busy = "false";
          setSubmitState(button, false, "Matching with evidence...", "Run AI match");
        }
      });
    }

    function renderMatchResults(result, container) {
      const matches = Array.isArray(result.matches) ? result.matches : [];
      if (!matches.length) {
        container.innerHTML = renderEmptyAiState("No campaign matches returned. Try broadening your preferences.");
        return;
      }

      container.innerHTML = `
        <div class="ai-card">
          <strong>${escapeHtml(result.summary || "Recommended campaign matches")}</strong>
        </div>
        ${matches.map(renderMatchCard).join("")}
      `;

      container.querySelectorAll("[data-match-campaign]").forEach((button) => {
        button.addEventListener("click", () => {
          state.selectedCampaignId = button.dataset.matchCampaign;
          renderCampaignDetail();
          hydrateFundingSelects();
          document.querySelector("#campaign")?.scrollIntoView({ behavior: "smooth" });
        });
      });
    }

    function renderMatchCard(match, index) {
      const campaign = getCampaign(match.campaignId);
      return `
        <article class="ai-card">
          <div class="ai-card-head">
            <span class="rank-pill">#${index + 1}</span>
            <strong>${escapeHtml(campaign?.title || match.campaignId)}</strong>
            <span>${percent(match.score)}</span>
          </div>
          <p>${escapeHtml(match.reason)}</p>
          <p><strong>Trust fit:</strong> ${escapeHtml(match.trustFit)}</p>
          <p><strong>Suggested action:</strong> ${escapeHtml(match.suggestedAction)}</p>
          ${campaign ? `<button class="mini-button active" type="button" data-match-campaign="${escapeAttribute(campaign.id)}">Open campaign</button>` : ""}
        </article>
      `;
    }

    function setupJournalDigest() {
      const button = document.querySelector("#generateDigest");
      const message = document.querySelector("#journalDigestMessage");
      const output = document.querySelector("#journalDigestOutput");
      if (!button || !message || !output) return;

      button.addEventListener("click", async () => {
        if (!ensureAiConfigured(message)) return;

        setSubmitState(button, true, "Generating digest...", "Generate AI impact digest");
        setFormMessage(message, "Summarizing only your saved activity and verified campaign updates.");

        try {
          const result = await apiJson("/api/ai/journal-summary", {
            method: "POST",
            body: JSON.stringify({
              activity: buildDonorActivity(),
              verification: state.verifications,
            }),
          });
          renderJournalDigest(result, output);
          setFormMessage(message, "Digest generated from evidence-backed activity.");
        } catch (error) {
          renderAiError(output, error);
          setFormMessage(message, error.message, true);
        } finally {
          setSubmitState(button, false, "Generating digest...", "Generate AI impact digest");
        }
      });
    }

    function renderJournalDigest(result, container) {
      container.innerHTML = `
        <article class="ai-card featured">
          <span class="eyebrow">Personal digest</span>
          <h3>${escapeHtml(result.headline)}</h3>
          <p>${escapeHtml(result.summary)}</p>
          <p class="ai-note">${escapeHtml(result.confidenceNote)}</p>
        </article>
        ${renderList("Proof points", result.proofPoints)}
        ${renderList("Next best actions", result.nextBestActions)}
      `;
    }

    function setupVerificationCopilot() {
      const form = document.querySelector("#verificationForm");
      const message = document.querySelector("#verificationMessage");
      const results = document.querySelector("#verificationResults");
      if (!form || !message || !results) return;

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (form.dataset.busy === "true") return;
        if (!ensureAiConfigured(message)) return;

        const button = form.querySelector("button[type='submit']");
        const formData = new FormData(form);
        const campaignId = formData.get("campaignId");
        const files = Array.from(document.querySelector("#verificationFiles")?.files || []);

        form.dataset.busy = "true";
        setSubmitState(button, true, "Reviewing evidence...", "Run AI verification");
        setFormMessage(message, "Preparing evidence safely before calling OpenAI.");

        try {
          const evidenceFiles = await readEvidenceFiles(files);
          const result = await apiJson("/api/ai/verify-ngo", {
            method: "POST",
            body: JSON.stringify({
              organizationId: formData.get("organizationId"),
              campaignId,
              requestedBadges: collectSelectedValues(form, "requestedBadges"),
              notes: formData.get("notes"),
              evidenceFiles,
            }),
          });
          renderVerificationResult(result, results);
          setFormMessage(
            message,
            `${result.publishedBadges?.length || 0} public badge(s) passed the evidence threshold.`,
          );
          await refreshCampaignVerification(campaignId);
        } catch (error) {
          renderAiError(results, error);
          setFormMessage(message, error.message, true);
        } finally {
          form.dataset.busy = "false";
          setSubmitState(button, false, "Reviewing evidence...", "Run AI verification");
        }
      });
    }

    function renderVerificationResult(result, container) {
      const suggestedBadges = Array.isArray(result.suggestedBadges) ? result.suggestedBadges : [];
      const publishedBadges = Array.isArray(result.publishedBadges) ? result.publishedBadges : [];

      container.innerHTML = `
        <article class="ai-card featured">
          <span class="eyebrow">Verification result</span>
          <h3>${escapeHtml(labelStatus(result.recommendedStatus))}</h3>
          <div class="confidence-meter" aria-label="${percent(result.overallConfidence)} overall confidence">
            <span style="width: ${Math.round((Number(result.overallConfidence) || 0) * 100)}%"></span>
          </div>
          <p><strong>Overall confidence:</strong> ${percent(result.overallConfidence)}</p>
          <p>${escapeHtml(result.adminSummary)}</p>
          <p class="ai-note">${escapeHtml(result.publicSummary)}</p>
          <p><strong>Human review:</strong> ${result.humanReviewRecommended ? "Recommended" : "No extra review flagged by AI"}</p>
        </article>
        <article class="ai-card">
          <strong>Suggested badges</strong>
          <div class="result-list">
            ${suggestedBadges.map(renderSuggestedBadge).join("") || "<span>No badge suggestions returned.</span>"}
          </div>
        </article>
        <article class="ai-card">
          <strong>Public badges published</strong>
          <div class="result-list">
            ${publishedBadges.map((badge) => `<span>${escapeHtml(badge.label)} (${percent(badge.confidence)})</span>`).join("") || "<span>No badge reached 90% confidence with evidence citations.</span>"}
          </div>
        </article>
        ${renderList("Missing items", result.missingItems)}
        ${renderList("Risk flags", result.riskFlags)}
        ${renderEvidenceCitations(result.evidenceCitations)}
      `;
    }

    function renderSuggestedBadge(badge) {
      const evidenceLabels = Array.isArray(badge.evidenceLabels) ? badge.evidenceLabels : [];
      const evidence = evidenceLabels.length ? evidenceLabels.join(", ") : "No evidence labels";
      const passes = Number(badge.confidence) >= APP_CONFIG.badgeConfidenceThreshold && evidenceLabels.length > 0;
      return `
        <span>
          ${escapeHtml(BADGE_LABELS[badge.type] || badge.label)} - ${percent(badge.confidence)}
          ${passes ? "(public-ready)" : "(admin-only)"}
          <small>${escapeHtml(badge.reason)} Evidence: ${escapeHtml(evidence)}</small>
        </span>
      `;
    }

    function renderEvidenceCitations(citations) {
      const items = Array.isArray(citations) ? citations : [];
      if (!items.length) return renderList("Evidence citations", []);
      return `
        <article class="ai-card">
          <strong>Evidence citations</strong>
          <div class="result-list">
            ${items
              .map(
                (item) => `
                  <span>
                    ${escapeHtml(item.label)} - ${percent(item.confidence)}
                    <small>${escapeHtml(item.supports)}</small>
                  </span>
                `,
              )
              .join("")}
          </div>
        </article>
      `;
    }

    function setupSurveyAnalysis() {
      const form = document.querySelector("#surveyForm");
      const message = document.querySelector("#surveyMessage");
      const results = document.querySelector("#surveyResults");
      if (!form || !message || !results) return;

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (form.dataset.busy === "true") return;
        if (!ensureAiConfigured(message)) return;

        const button = form.querySelector("button[type='submit']");
        const formData = new FormData(form);
        const responses = String(formData.get("responses") || "")
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean);

        if (!responses.length) {
          setFormMessage(message, "Paste at least one survey response before running AI analysis.", true);
          return;
        }

        form.dataset.busy = "true";
        setSubmitState(button, true, "Reading responses...", "Run survey intelligence");
        setFormMessage(message, "Looking for demand signals, objections, and proof gaps.");

        try {
          const result = await apiJson("/api/ai/survey-analysis", {
            method: "POST",
            body: JSON.stringify({
              title: cleanText(formData.get("title"), "Untitled survey", 120),
              campaignId: formData.get("campaignId"),
              questions: formData.get("questions"),
              responses,
            }),
          });
          renderSurveyResult(result, results);
          setFormMessage(message, "Market intelligence generated from submitted responses.");
        } catch (error) {
          renderAiError(results, error);
          setFormMessage(message, error.message, true);
        } finally {
          form.dataset.busy = "false";
          setSubmitState(button, false, "Reading responses...", "Run survey intelligence");
        }
      });
    }

    function renderSurveyResult(result, container) {
      container.innerHTML = `
        <article class="ai-card featured">
          <span class="eyebrow">Campaign readiness</span>
          <h3>${escapeHtml(labelStatus(result.campaignReadiness))}</h3>
          <p>${escapeHtml(result.summary)}</p>
        </article>
        ${renderList("Demand signals", result.demandSignals)}
        ${renderList("Repeated objections", result.repeatedObjections)}
        ${renderList("Willingness-to-pay clues", result.willingnessToPayClues)}
        ${renderList("Buyer or beneficiary segments", result.segments)}
        ${renderList("Proof to strengthen fundraising", result.recommendedProof)}
      `;
    }

    async function apiJson(pathname, options = {}) {
      const headers = {
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {}),
      };
      const response = await fetch(pathname, { ...options, headers });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        const error = new Error(payload.message || `Request failed with status ${response.status}.`);
        error.status = response.status;
        error.payload = payload;
        throw error;
      }

      return payload;
    }

    function ensureAiConfigured(messageElement) {
      if (state.aiStatus?.aiConfigured) return true;

      const message = state.aiStatusError
        ? `${state.aiStatusError} Start the Node server and set OPENAI_API_KEY to run real AI analysis.`
        : "Set OPENAI_API_KEY on the server to run real AI analysis. No fake AI output is shown.";
      setFormMessage(messageElement, message, true);
      return false;
    }

    function collectSelectedValues(form, name) {
      return Array.from(form.querySelectorAll(`input[name="${name}"]:checked`)).map((input) => input.value);
    }

    function buildDonorActivity() {
      return {
        contributions: state.contributions,
        pledges: state.pledges,
        satisfaction: state.satisfaction,
      };
    }

    async function readEvidenceFiles(files) {
      const maxFileBytes = state.aiStatus?.maxFileBytes || APP_CONFIG.maxFileBytesFallback;
      const maxRequestBytes = state.aiStatus?.maxRequestBytes || APP_CONFIG.maxRequestBytesFallback;
      let totalBytes = 0;
      const payloads = [];

      for (const file of files) {
        if (file.size > maxFileBytes) {
          throw new Error(`${file.name} is larger than the ${Math.round(maxFileBytes / 1024 / 1024)} MB file limit.`);
        }
        totalBytes += file.size;
        if (totalBytes > maxRequestBytes) {
          throw new Error(`Evidence uploads exceed the ${Math.round(maxRequestBytes / 1024 / 1024)} MB request limit.`);
        }
        payloads.push(await readFileAsEvidence(file));
      }

      return payloads;
    }

    function readFileAsEvidence(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
        reader.onload = () => {
          const raw = String(reader.result || "");
          const data = raw.includes(",") ? raw.split(",").pop() : raw;
          resolve({
            filename: file.name,
            mimeType: file.type || inferMimeType(file.name),
            sizeBytes: file.size,
            label: file.name,
            data,
          });
        };
        reader.readAsDataURL(file);
      });
    }

    function inferMimeType(filename) {
      const extension = filename.toLowerCase().split(".").pop();
      const lookup = {
        txt: "text/plain",
        pdf: "application/pdf",
        png: "image/png",
        jpg: "image/jpeg",
        jpeg: "image/jpeg",
        webp: "image/webp",
      };
      return lookup[extension] || "application/octet-stream";
    }

    function renderList(title, items) {
      const safeItems = Array.isArray(items) ? items : [];
      return `
        <article class="ai-card">
          <strong>${escapeHtml(title)}</strong>
          <div class="result-list">
            ${safeItems.map((item) => `<span>${escapeHtml(item)}</span>`).join("") || "<span>No items returned.</span>"}
          </div>
        </article>
      `;
    }

    function renderEmptyAiState(message) {
      return `
        <article class="ai-card empty-ai">
          <strong>Nothing to show yet</strong>
          <p>${escapeHtml(message)}</p>
        </article>
      `;
    }

    function renderAiError(container, error) {
      container.innerHTML = `
        <article class="ai-card empty-ai">
          <strong>AI action did not run</strong>
          <p>${escapeHtml(error.message || "Check server logs and try again.")}</p>
        </article>
      `;
    }

    function labelStatus(value) {
      return String(value || "unknown")
        .replace(/_/g, " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
    }

    function setupOnboarding() {
      const form = document.querySelector("#onboardingForm");
      const prev = document.querySelector("#prevStep");
      const next = document.querySelector("#nextStep");
      const message = document.querySelector("#onboardingMessage");
      if (!form || !prev || !next || !message) return;

      Object.entries(state.onboarding).forEach(([name, value]) => {
        const field = form.elements[name];
        if (!field) return;
        if (field.type === "checkbox") {
          field.checked = Boolean(value);
        } else {
          field.value = value;
        }
      });

      updateOnboardingStep();

      form.addEventListener("input", () => {
        saveOnboardingDraft(form);
        setFormMessage(message, "Draft saved locally.");
      });

      document.querySelectorAll(".step-dot").forEach((dot) => {
        dot.addEventListener("click", () => {
          state.onboardingStep = Number(dot.dataset.step);
          updateOnboardingStep();
        });
      });

      prev.addEventListener("click", () => {
        state.onboardingStep = Math.max(0, state.onboardingStep - 1);
        updateOnboardingStep();
      });

      next.addEventListener("click", () => {
        state.onboardingStep = Math.min(3, state.onboardingStep + 1);
        updateOnboardingStep();
      });

      form.addEventListener("submit", (event) => {
        event.preventDefault();
        saveOnboardingDraft(form);

        const orgName = cleanText(form.orgName.value, "New invited organization", 100);
        const canApprove = ADMIN_REQUIRED_CHECKS.every((name) => form.elements[name]?.checked);

        state.adminOrganizations.unshift({
          id: `draft-${Date.now()}`,
          name: orgName,
          status: canApprove ? "Ready for admin review" : "Missing required checks",
          notes: canApprove
            ? "All onboarding checklist items marked ready. Admin must still review documents and evidence."
            : "Invite accepted, but the NGO must finish the background-check checklist before approval.",
          canApprove,
        });

        writeStorage(STORAGE_KEYS.adminOrganizations, state.adminOrganizations);
        renderAdminQueue();
        hydrateAiSelects();
        setFormMessage(message, `${orgName} submitted for admin review.`);
      });
    }

    function saveOnboardingDraft(form) {
      const draft = {};
      Array.from(form.elements).forEach((field) => {
        if (!field.name) return;
        draft[field.name] = field.type === "checkbox" ? field.checked : field.value;
      });
      state.onboarding = draft;
      writeStorage(STORAGE_KEYS.onboarding, draft);
    }

    function updateOnboardingStep() {
      document.querySelectorAll(".step-dot").forEach((dot) => {
        dot.classList.toggle("active", Number(dot.dataset.step) === state.onboardingStep);
      });
      document.querySelectorAll(".onboarding-step").forEach((panel) => {
        panel.classList.toggle("active", Number(panel.dataset.stepPanel) === state.onboardingStep);
      });
    }

    function renderAdminQueue() {
      const queue = document.querySelector("#orgReviewQueue");
      const reviewCount = document.querySelector("#reviewCount");
      if (!queue || !reviewCount) return;

      reviewCount.textContent = `${state.adminOrganizations.length} pending`;
      queue.innerHTML = state.adminOrganizations.map(renderAdminQueueItem).join("");

      queue.querySelectorAll("[data-admin-action]").forEach((button) => {
        button.addEventListener("click", handleAdminAction);
      });
    }

    function renderAdminQueueItem(org) {
      return `
        <article class="queue-item" data-org-id="${escapeAttribute(org.id)}">
          <strong>${escapeHtml(org.name)}</strong>
          <span>${escapeHtml(org.status)}</span>
          <p>${escapeHtml(org.notes)}</p>
          <div class="queue-actions">
            <button class="mini-button" type="button" data-admin-action="approve" ${org.canApprove ? "" : "disabled"}>Approve</button>
            <button class="mini-button" type="button" data-admin-action="changes">Need changes</button>
            <button class="mini-button" type="button" data-admin-action="flag">Flag risk</button>
          </div>
        </article>
      `;
    }

    function handleAdminAction(event) {
      const button = event.currentTarget;
      const item = button.closest("[data-org-id]");
      const org = state.adminOrganizations.find((candidate) => candidate.id === item?.dataset.orgId);
      if (!org) return;

      const action = button.dataset.adminAction;
      if (action === "approve") {
        if (!org.canApprove) return;
        org.status = "Approved";
        org.notes = "Organization can now submit campaigns for manual approval.";
      }

      if (action === "changes") {
        org.status = "Needs changes";
        org.notes = "Admin requested clearer documents or evidence before approval.";
        org.canApprove = false;
      }

      if (action === "flag") {
        org.status = "Risk flagged";
        org.notes = "Hidden from public surfaces until trust safety review is complete.";
        org.canApprove = false;
      }

      writeStorage(STORAGE_KEYS.adminOrganizations, state.adminOrganizations);
      renderAdminQueue();
      hydrateAiSelects();
    }
  })();
}
