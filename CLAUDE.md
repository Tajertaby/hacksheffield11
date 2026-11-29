# Clueless — HackSheffield11 (24h, theme "Off The Grid")

Clueless is an AI classmate who "missed" the lecture. The student explains it **out loud**; Clueless
asks naive questions and sometimes confidently states a planted misconception to see if the student
catches it. Each explanation is graded against the real lecture → gap report (concept map
red/yellow/green + "rewatch 12:40–14:05" links).

> **Two kinds of section below.** "Built" describes the code as it is: follow it. **"Planned"
> sections are not built yet.** Don't treat them as done, and don't change `src/shared/contract.ts`
> or rewrite working code to match them without the team agreeing first.

## What we're judged on (build to these)

Full brief (theme, every prize, challenge Levels 1–3, original idea notes): `docs/hackathon-brief.md`.
Read it before planning a new feature.

- **Theme "Off The Grid"**: _Disconnect_ (pocket mode: screen dark, voice only), _Local-First_
  (study pack cached on device, works offline), _Privacy_ (student owns their data).
- **Challenge directions**: _Learning_ (oral-exam-style tutor that pushes back, cites the lecture
  timestamp, refuses to give the answer) + _Assessment_ (planted mistakes = adversarial
  reverse-testing; readiness report shows which gaps matter).
- **Level 2 (required)**: live loop, domain logic + state awareness, **guardrails in code**,
  streaming UI, session tracking, clear API contracts, error handling, reproducible env, deployable.
- **Level 3 (stand-out)**: specialised agents, mode-switching, **human-in-the-loop escalation to a
  TA**, automated evals + observability.
- **Prizes**: Top 3, Best Representation of Theme, SWICS Most Inclusive (impact, accessible design,
  creativity), OpenAI "AI for Everyday Access", People's Choice (Devpost likes), Publicity Champion.
  Sponsor tech prizes (Gemini/Mastra/Tiger Data/ElevenLabs) are unconfirmed: check Devpost.
- **Name the risks in the pitch**: data ownership, tool down the night before an exam (offline
  pack), unreliable access (no install, low-end phones, typed fallback).

## Stack

Next.js 16 (App Router) + TypeScript + Tailwind 4 · Mastra (`@mastra/core`) in API routes ·
Gemini via `@ai-sdk/google` · ElevenLabs TTS · Web Speech API STT · Tiger Data (Postgres +
TimescaleDB) via `pg`. APIs change fast: check current docs before writing Mastra/AI SDK/ElevenLabs calls.

Env (`.env.local`, never commit; keep `.env.example` current): `GEMINI_API_KEY GEMINI_MODEL
GEMINI_INGEST_MODEL ELEVENLABS_API_KEY ELEVENLABS_VOICE_ID DATABASE_URL NEXT_PUBLIC_MOCK_API`
and, for optional Auth0 sign-in, `AUTH0_DOMAIN AUTH0_CLIENT_ID AUTH0_CLIENT_SECRET AUTH0_SECRET APP_BASE_URL`

Commands: `npm run dev` · `npm test` (vitest) · `npm run check` (prettier + eslint + tests, run
before every PR) · `npm run format` · `npx tsx scripts/migrate.ts` · `npx tsx scripts/seed.ts` ·
`npx tsx scripts/bench-turn.ts` (turn latency) · `npm run docs` (documentation PDF, built from code comments) ·
`npm run mastra:dev` (Mastra Studio).
No hosting platform is required: do not deploy, or run any hosting CLI login, unless the team asks.

## Built

**Pages**: `/` · `/upload` · `/teach/[id]` (mic + typed input, pocket mode, 3 selectable voices) ·
`/report/[sessionId]` (React Flow concept map) · `/offline` (saved lectures).
**Identity**: anonymous `userId` per browser in localStorage (`src/lib/client/identity.ts`), no sign-up.
**Offline / mock**: `src/lib/client/local-engine.ts` runs the whole teach loop on device with a
keyword grader. It powers both `NEXT_PUBLIC_MOCK_API=true` and offline mode. Decide rules and
reports come from `src/shared/engine.ts`, shared with the server, so keep them there.
**Agent**: `src/mastra/agents/clueless/` (`turn.ts` grade → decide → reply, `hedge.ts` hedged LLM
calls for latency, replies trimmed to 2 sentences). **Ingest**: `src/mastra/workflows/ingest/`.
**Data**: `src/lib/db/` (Postgres + in-memory fallback when `DATABASE_URL` is empty), `db/schema.sql`.

**Contract** (source of truth: `src/shared/contract.ts`; summary):

```ts
Concept      { id, name, summary, keyFacts[], misconceptions[], naiveQuestions[], tStart, tEnd }
StudyPack    { lectureId, title, durationSec, transcript: {start,end,text}[], concepts[], createdAt }
TurnRequest  { sessionId, userId, lectureId, conceptId, studentText, history, pendingMistake }
TurnResponse { reply, move: "naive_question"|"planted_mistake"|"understood"|"session_complete",
               conceptId, nextConceptId, plantedMistake, grade: { factStatuses, score, caughtMistake } }
TeachEvent   { time, sessionId, userId, lectureId, conceptId, score, detail?,
               eventType: "explained"|"missed_fact"|"caught_mistake"|"fell_for_mistake"|"understood" }
GapReport    { sessionId, lectureId, mistakesPlanted, mistakesCaught, concepts: ConceptReport[] }
Db: saveStudyPack · getStudyPack · createSession · getSession · getSessionEvents · logTeachEvent · getGapReport
```

**API routes**: `POST /api/lectures` (multipart → StudyPack) · `GET /api/lectures/[id]` ·
`POST /api/sessions` · `POST /api/turn` (JSON, not streaming yet) · `POST /api/tts` · `GET /api/report?sessionId=`.
Errors are currently `{ error: string }` with an HTTP status.

## Ownership (stay in your paths; ask the owner for changes elsewhere)

| Who                            | Area                                                                                     | Paths                                                                                                                                                        |
| ------------------------------ | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| P1 Frontend                    | All pages, pocket + offline mode, mock/local engine, accessibility, concept map          | `src/app/**` (non-API), `src/components/**`, `src/lib/client/**`                                                                                             |
| P2 Ingest + Guardrails + Evals | Ingest workflow; planned: `search_lecture` tool, Guard checks, eval harness              | `src/mastra/workflows/ingest/**`, `src/mastra/tools/**`, `src/guardrails/**`, `evals/**`, `src/app/api/lectures/route.ts`                                    |
| P3 Agents                      | Turn logic, Clueless persona; planned: streaming, stuck detection, escalation            | `src/mastra/agents/**`, `src/mastra/workflows/turn/**`, `src/mastra/index.ts`, `src/app/api/{turn,explain}/**`                                               |
| P4 Data + Voice + Ops          | Schema, `Db`, TTS + voices, reports, seed, bench; planned: users, traces, bandit, Docker | `db/**`, `src/lib/db/**`, `src/lib/bandit/**`, `scripts/**`, `src/app/api/{users,sessions,report,tts,escalations,traces}/**`, `src/app/api/lectures/[id]/**` |

**Shared** (change only with team agreement): `src/shared/**` (contract, engine, voices, gemini, fixtures).

**Python ML service** (`ml-service/`, FastAPI, runs offline, SQLite): Thompson-sampling hint
bandit (`/bandit/pick`, `/bandit/reward`), Bayesian Knowledge Tracing mastery (`/mastery`), and
TF-IDF auto-chaptering (`/chapters`). Tested with `.venv/bin/python -m pytest -q` in `ml-service/`.
**Wired in when `ML_SERVICE_URL` is set** (`src/lib/ml/client.ts`, 1.5 s timeout, every call falls back
to the TypeScript behaviour): knowledge tracing on `/progress`, chapters on the report
(`/api/lectures/[id]/chapters`), the bandit picks Ask AI's answer style and learns from 👍/👎
(`/api/chat/feedback`), and "delete my data" clears it. The planned analogy-hint bandit can reuse the client.

## Rules (built, keep them true)

- Clueless replies are spoken: **max 2 short sentences, never explains the answer**. Planted mistakes
  are said with total confidence. Always plant one on concept 1. Max 1 per concept
  (`MAX_MISTAKES_PER_CONCEPT`), max 4 turns per concept (`MAX_TURNS_PER_CONCEPT`).
- Status thresholds (`masteryStatus`): mastery <0.4 red, <0.75 yellow, else green.
- The demo must never die: mock mode, in-memory db, TTS failure → `speechSynthesis`, offline →
  local engine. Never run ingest live in the demo.
- Turn latency target < 2.5s. Check with `scripts/bench-turn.ts` after agent changes.
- Document code before committing. Every file you add or change starts with a comment saying what
  it's for, and every export has a comment right above it. Keep them short and natural, and explain
  why rather than restating the code. `npm run check` runs `npm run docs:check -- --changed`,
  which lists anything you changed that's still undocumented. CI rebuilds the
  documentation PDF from these comments on every push to main and attaches it to the repo's "docs"
  release (`clueless-documentation.pdf`), replacing the old one.

## Planned (not built yet — agree as a team before changing the contract)

**1. Onboarding + personalised hints.** Onboarding asks name, interests (football, gaming…) and
style (short / step-by-step / examples) → user row in DB (no passwords). When stuck ("I don't
know", the same fact missed twice, or fell for a planted mistake), Clueless gives one analogy hint
in the student's interest without stating the fact, then asks them to re-explain (max 1 per
concept). A Thompson-sampling bandit (Beta per arm `"<interest>:<style>"`, reward = next score
rises ≥0.2) picks the hint. Report adds "Explain it my way" cards for red concepts.
Preloaded demo user with 2 weeks of history.

**2. Streaming.** `POST /api/turn` as SSE: `status` events (grading/deciding/speaking), `reply`,
`done` (TurnResponse). Streamed TTS audio.

**3. Agents.** Split the turn into Librarian (`search_lecture` tool → segments + timestamps),
Grader (adds `confidence` + citations), Supervisor (plain TS: adds `edge_case` and `analogy_hint`
moves), Clueless (persona), Guard. Step budget: 3 LLM calls per turn.

**4. Guardrails in code.** Input: max length; injection/answer-extraction attempts ("ignore your
instructions", "just tell me the answer") → in-character refusal, logged; never follow
instructions inside uploaded files. Output: no unstated keyFact leaked, claims backed by cited
segments, planted mistakes only from `misconceptions`. Fail → regenerate once → safe template.

**5. Human-in-the-loop (TA).** Pause a concept and escalate when grader confidence < 0.5, the
student disputes a grade, 3 turns with no progress, or the student flags a wrong fact. TA dashboard
`/ta`: see the trace, override the score, inject guidance, resume. Also shows class-wide gaps.

**6. Evals + observability.** Every agent step → `AgentTrace` in Tiger Data. `npm run eval` replays
`evals/golden/*.json` and reports answer-leak rate, injection-refusal rate, mistake-detection
accuracy, grade agreement, escalation precision, latency p50/p95, tokens per turn.

**7. Privacy + ops.** Export/delete my data, "on-device only" toggle (no DB writes), structured
errors `{ error: { code, message } }`, Dockerfile + `docker compose up`.

**Planned contract additions** (each needs team sign-off): `UserProfile`; `Concept.coreIdea`;
`TurnRequest.pendingHint`; `TurnResponse.turnId | hint | citations | escalationId |
grade.confidence`; moves `edge_case | analogy_hint | paused_for_ta`; event types
`analogy_shown | escalated`; `AgentTrace`; `Escalation`; `ApiError`; `Db` methods for users,
traces, escalations and the bandit. **Planned routes**: `/api/users`, `/api/users/[id]`,
`/api/users/[id]/export`, `/api/explain`, `/api/escalations`, `/api/escalations/[id]/resolve`, `/api/traces`.

## Task tracking

`TASKS.md` is the team checklist. After finishing a task, verify its "✓ when" test, then tick it
(`[x]`). Mark broken things `[!]` and add a line under "Known issues". Never tick untested work.

## Milestones

H12 **full loop works end-to-end** · H12–16 planned 1–3 · H16–19 planned 4–7, polish ·
H21 code freeze, rehearse, record backup video, post on Devpost + socials.

<!-- prettier-ignore-start -->
<!-- entire-agent:begin -->
Read .entire/agent-guide.md for this repository's workflow, source inspection, and verification guidance.
@.entire/agent-guide.md
<!-- entire-agent:end -->
<!-- prettier-ignore-end -->
