# Drishti Capital MVP Prototype

This is a React MVP prototype for an India-first, trust-first social enterprise funding platform.

## What Is Implemented

- Curated campaign discovery with cause filters, urgency, progress, and donation/loan tags.
- Campaign trust profile with problem, solution, impact, usage ledger, verification packet, milestone timeline, loan risk note, and evidence-backed updates.
- Donation flow with amount selection, UPI/card/net banking choice, duplicate-submit prevention, and impact receipt generation.
- Zero/low-interest social-loan pledge flow with repayment-risk disclosure and partner/manual review status.
- Local demo persistence for donation receipts, loan pledges, onboarding drafts, and satisfaction ratings.
- Invite-only NGO onboarding stepper with save-and-resume draft behavior and background-check checklist.
- Admin trust desk for organization review, campaign approval reminders, disbursement tracking, support, and risk flags.
- AI trust layer with server-side OpenAI Responses API calls, structured JSON outputs, and no browser API-key exposure.
- NGO Verification Copilot with evidence uploads, SQLite persistence, audit logs, and public badges only when confidence is `90%+` with citations.
- Public AI-assisted badges for legal, bank, signatory, past-work, reference, and evidence review checks.
- Donor impact matching, campaign assistant prompts, and market survey intelligence panels.
- Global AI guide chatbot that helps users find the right page and understand what each area does.
- Routed React + TypeScript frontend with Tailwind styling, simple on-page feature explanations, loading states, and mobile actions.
- Campaign-level AI assistant prompts for risk, proof, and money-use questions through the backend only.
- Seed data bridged from `data.js` into typed frontend models, so the next phase can replace it with API responses.
- Small Node API + React static server with security headers, path traversal protection, SPA route fallback, streamed responses, SQLite storage, and graceful shutdown.

## Run Locally

Install dependencies, build the React app, then serve it with Node:

```powershell
cd C:\Users\lenovo\Desktop\Developer\social-impact-mvp
npm install
npm run build
npm start
```

Then visit `http://localhost:5173`.

If `5173` is already in use, run on another port:

```powershell
$env:PORT='5174'
npm start
```

For frontend-only development, run Vite on `http://localhost:5174` and keep the backend on `http://localhost:5173`:

```powershell
npm run backend
npm run dev
```

If your terminal still resolves `node` incorrectly on Windows, run:

```powershell
& 'C:\Program Files\nodejs\node.exe' server.js
```

Do not run `node app.js`; the active frontend entry is `src/main.tsx`.

## AI Setup

AI features call OpenAI from `server.js` only. Set your key before starting the server:

```powershell
$env:OPENAI_API_KEY='sk-...'
$env:OPENAI_MODEL='gpt-5.4-mini'
npm start
```

If `OPENAI_API_KEY` is missing, the UI shows a setup message and does not generate fake AI output.

Persistent AI outputs are stored in `data/sahaaya.db` for the current local build, which is ignored by Git. Evidence upload support is intentionally small for the MVP: `.txt`, `.pdf`, `.png`, `.jpg`, `.jpeg`, and `.webp`, with `5 MB` per file and `10 MB` per request.

## Quality Checks

```powershell
npm run check
```

This builds the React app, checks JavaScript syntax, validates AI/server routes, confirms SPA fallback support, and verifies the frontend does not reference OpenAI keys.

## Scalable Structure

- `data.js`: seed data that can be replaced by backend API responses.
- `ai-schemas.js`: strict JSON schemas for AI verification, navigation chat, matching, campaign assistant, and survey outputs.
- `src/`: React routes, typed models, API client, local demo state, and Tailwind UI.
- `server.js`: Node API + built React static server for local demos.
- `dist/`: generated React build output after `npm run build`.
- `docs/ARCHITECTURE.md`: next-phase architecture and guardrails.

## Notes For Next Build Phase

- Replace prototype payment receipt creation with a real payment gateway flow.
- Route loan pledges through a regulated partner or compliant manual workflow before disbursement.
- Move campaign, organization, review, contribution, pledge, and satisfaction data into a backend database.
- Add authentication and role-based access for funders, NGOs, and admins.
- Connect document uploads, PAN/bank validation, reference checks, and admin audit logs.
