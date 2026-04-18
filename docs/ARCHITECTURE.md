# Drishti Capital MVP Architecture

This prototype keeps a small Node backend while using a routed React frontend, so the product can grow without rewriting the trust and AI concepts.

## Current Layers

- `index.html`: Vite/React mount point.
- `src/`: React routes, typed frontend models, local demo persistence hooks, API client, and Tailwind UI.
- `dist/`: generated React static build served by `server.js`.
- `data.js`: seed data for campaigns and admin review queues. In production, this becomes API data.
- `ai-schemas.js`: strict JSON schemas for OpenAI verification, navigation chat, matching, campaign assistant, and market survey outputs.
- `server.js`: small Node API + React static server with security headers, SPA fallback, path traversal protection, streaming file responses, SQLite persistence, OpenAI calls, and graceful shutdown.
- `data/sahaaya.db`: local SQLite store for AI outputs, evidence metadata, badge state, survey analyses, and audit logs. This file is ignored by Git for the current local build.

## AI Trust Layer

- Browser code never receives `OPENAI_API_KEY`; all AI calls go through `server.js`.
- `GET /api/ai/status` reports model, setup state, upload limits, badge threshold, and database readiness.
- `POST /api/ai/verify-ngo` runs the NGO Verification Copilot, persists the full structured result, stores evidence metadata, and publishes only badges with `90%+` confidence and evidence citations.
- `GET /api/campaigns/:campaignId/verification` returns public-safe AI-assisted badges, evidence labels, confidence, last checked date, and a trust note saying the badge is not a legal guarantee.
- `POST /api/ai/match-campaigns` ranks campaigns using donor preferences, activity, campaign facts, and verification context.
- `POST /api/ai/survey-analysis` extracts demand signals, objections, willingness-to-pay clues, segments, and proof recommendations from pasted survey responses.
- `POST /api/ai/campaign-assistant` answers campaign risk, proof, and money-use questions from supplied campaign facts and public verification context.
- `POST /api/ai/navigation-chat` powers the floating AI guide and returns short answers plus safe route suggestions.
- If `OPENAI_API_KEY` is missing, AI endpoints return a setup error and the UI renders that message instead of fake output.

## Scalability Direction

- Replace `data.js` with backend API responses while keeping the same campaign and review object shapes.
- Move localStorage-backed records into database tables for contributions, loan pledges, onboarding drafts, satisfaction signals, and admin reviews.
- Move seed campaigns and organizations into API-backed tables while keeping the current object shapes for the frontend.
- Add backend API tables for the React routes before adding authentication or multi-user state.
- Keep regulated loan operations behind a partner/manual workflow until the compliance model is finalized.
- Add role-based authentication before real funder, NGO, or admin data is stored.
- Replace JSON/base64 evidence upload payloads with signed object storage uploads once file volume grows.

## Best-Practice Guardrails

- User-entered values are cleaned and escaped before rendering to reduce XSS risk in the prototype.
- Forms prevent duplicate submissions while async demo actions are pending.
- Admin approval is disabled unless required onboarding checks are complete.
- AI features use Structured Outputs schemas before rendering.
- Evidence uploads are limited to `.txt`, `.pdf`, `.png`, `.jpg`, `.jpeg`, and `.webp`, with `5 MB` per file and `10 MB` per request.
- Public verification badges are labeled AI-assisted and require evidence citations.
- Static validation checks React entry files, route coverage, AI routes, SPA fallback support, key handling boundaries, and server hardening basics.
