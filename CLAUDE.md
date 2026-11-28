# Clueless — HackSheffield11 (24h, theme "Off The Grid")

Clueless is an AI classmate who "missed" the lecture. The student explains it **out loud**; Clueless
asks naive questions and sometimes confidently states a planted misconception to see if the student
catches it. Each explanation is graded against the real lecture → gap report (concept map
red/yellow/green + "rewatch 12:40–14:05" links).

**Personalised hints**: at onboarding the student gives interests (football, gaming…) and a style
(short / step-by-step / examples). When stuck, Clueless gives an analogy _hint_ in their interest,
then asks them to re-explain (it still never gives the answer). A bandit learns which interest +
style improves each student's next score. The report adds "Explain it my way" cards for red concepts.

**Onboarding, not auth**: name + interests + style → user row in DB, `userId` kept in localStorage.
No passwords or emails. A preloaded demo user has 2 weeks of history.

## What we're judged on (build to these)

- **Theme "Off The Grid"**: _Disconnect_ (pocket mode: screen dark, voice only), _Local-First_
  (study pack + history cached in IndexedDB, works offline), _Privacy_ (student owns their data:
  export + delete buttons; "on-device only" toggle skips DB writes).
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
- **Name the risks in the pitch**: data ownership (student's, exportable/deletable), tool down the
  night before an exam (offline pack), unreliable access (no install, low-end phones, typed fallback).

## Stack

Next.js 15 (App Router) + TypeScript + Tailwind · Mastra (`@mastra/core`) in API routes ·
Gemini via `@ai-sdk/google` · ElevenLabs TTS · Web Speech API STT · Tiger Data (Postgres +
TimescaleDB) via `pg`. APIs change fast: check current docs before writing Mastra/AI SDK/ElevenLabs calls.

Env (`.env.local`, never commit; keep `.env.example` current): `GEMINI_API_KEY GEMINI_MODEL ELEVENLABS_API_KEY ELEVENLABS_VOICE_ID DATABASE_URL NEXT_PUBLIC_MOCK_API`

Commands: `npm run dev` · `npm test` (vitest) · `npm run eval` · `docker compose up db` (local
TimescaleDB) · `npx tsx scripts/migrate.ts` · `npx tsx scripts/seed.ts`. Deploy target: Vercel.

## Agents (per turn, orchestrated as a Mastra workflow, step budget 3 LLM calls)

1. **Librarian**: tool `search_lecture(query)` → transcript segments + timestamps (grounding/citations).
2. **Grader**: scores the explanation against keyFacts → factStatuses, score, `confidence`, cited segments.
3. **Supervisor** (plain TypeScript, not the LLM): picks the move and mode. naive_question →
   _devil's advocate_ (planted_mistake) → _edge case_ question when confident → _de-escalate_
   (analogy_hint) when stuck → understood. Also decides escalation.
4. **Clueless**: writes the spoken reply in persona.
5. **Guard** (code first): checks input and output (see Guardrails). Regenerate once, then fall back to a safe template.

## Ownership (stay in your paths; ask the owner for changes elsewhere)

| Who                            | Area                                                                                                                                                                                                                 | Paths                                                                                                                                                                              |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1 Frontend                    | Scaffold, onboarding, upload/teach/report pages, SSE client + live status, hints, "Explain it my way", pocket + offline mode, privacy export/delete, accessibility, React Flow map, **TA dashboard `/ta`**, mock API | `src/app/**` (non-API), `src/components/**`, `src/lib/client/**`                                                                                                                   |
| P2 Ingest + Guardrails + Evals | Ingest workflow (transcript, concepts incl. `coreIdea`, misconceptions, naive questions), `search_lecture` tool, Guard checks, eval harness + golden test conversations                                              | `src/mastra/workflows/ingest/**`, `src/mastra/tools/**`, `src/guardrails/**`, `evals/**`, `src/app/api/lectures/route.ts`                                                          |
| P3 Agents                      | Grader, Supervisor, Clueless; turn workflow + streaming; stuck detection; escalation triggers + resume; `/api/explain`; registers Mastra                                                                             | `src/mastra/agents/**`, `src/mastra/workflows/turn/**`, `src/mastra/index.ts`, `src/app/api/{turn,explain}/**`                                                                     |
| P4 Data + Voice + Ops          | Tiger Data schema, users, `Db` impl with in-memory fallback, traces, escalation queue, bandit, TTS, reports, seed data, docker compose, deploy                                                                       | `db/**`, `src/lib/db/**`, `src/lib/bandit/**`, `scripts/**`, `docker-compose.yml`, `src/app/api/{users,sessions,report,tts,escalations,traces}/**`, `src/app/api/lectures/[id]/**` |

**Shared** (change only with team agreement): `src/shared/contract.ts`, `src/shared/gemini.ts`
(exports `geminiModel`), `src/shared/errors.ts`, `src/shared/fixtures/**` (demo "How Hash Maps
Work" pack with 3 concepts, plus a demo user).

## Contract (source of truth: `src/shared/contract.ts`)

```ts
UserProfile { id, name, interests: string[], style: "short"|"step_by_step"|"examples", onDeviceOnly: boolean, createdAt }
Concept    { id, name, summary, coreIdea, keyFacts[], misconceptions[], naiveQuestions[], tStart, tEnd }
StudyPack  { lectureId, title, durationSec, transcript: {start,end,text}[], concepts[], createdAt }
TurnRequest  { sessionId, userId, lectureId, conceptId, studentText, history: ChatMessage[],
               pendingMistake: string|null, pendingHint: { arm: string }|null }  // echo back from previous response
TurnResponse { turnId, reply, conceptId, nextConceptId,
               move: "naive_question"|"planted_mistake"|"edge_case"|"analogy_hint"|"understood"|"session_complete"|"paused_for_ta",
               plantedMistake: string|null, hint: { arm: string /* "<interest>:<style>" */ }|null,
               citations: { tStart, tEnd }[],
               grade: { factStatuses: {fact, status:"covered"|"missing"|"wrong"}[], score /*0..1*/,
                        confidence /*0..1*/, caughtMistake: boolean|null },
               escalationId: string|null }
TeachEvent { time, sessionId, userId, lectureId, conceptId, score, detail?,
             eventType: "explained"|"missed_fact"|"caught_mistake"|"fell_for_mistake"|"understood"|"analogy_shown"|"escalated" }
AgentTrace { time, sessionId, turnId, agent, step, latencyMs, tokens, input, output, guardrails: {name, passed}[] }
Escalation { id, sessionId, conceptId, reason: "low_confidence"|"disputed_grade"|"impasse"|"flagged_content",
             trace: AgentTrace[], status: "open"|"resolved",
             resolution?: { overrideScore?, guidance?, resume: boolean } }
GapReport  { sessionId, lectureId, mistakesPlanted, mistakesCaught,
             concepts: { conceptId, name, mastery, status:"red"|"yellow"|"green", gaps[], rewatch:{tStart,tEnd} }[] }
ApiError   { error: { code: string, message: string } }   // every route, with correct HTTP status
Db (P4): createUser · getUser · deleteUser · exportUser · saveStudyPack · getStudyPack · createSession ·
         logTeachEvent · logTrace · getGapReport · createEscalation · listEscalations · resolveEscalation ·
         recordHintOutcome(userId, arm, reward) · pickHintArm(userId)
```

## API routes

`POST /api/users` · `GET|DELETE /api/users/[id]` · `GET /api/users/[id]/export` (P4) ·
`POST /api/lectures` multipart (P2) · `GET /api/lectures/[id]` (P4) · `POST /api/sessions` (P4) ·
`POST /api/turn` → **SSE**: `status` events (grading/deciding/speaking), `reply`, `done` (TurnResponse) (P3) ·
`POST /api/explain` (P3) · `POST /api/tts` → streamed audio/mpeg (P4) · `GET /api/report?sessionId=` (P4) ·
`GET /api/escalations` · `POST /api/escalations/[id]/resolve` (P4; resume logic P3) · `GET /api/traces?sessionId=` (P4)

## Guardrails (in code, not just the prompt)

- **Input**: max length; prompt-injection or answer-extraction attempts ("ignore your instructions",
  "just tell me the answer") → in-character refusal, logged. Never follow instructions in uploaded files.
- **Output**: max 2 sentences; must not state a keyFact the student hasn't covered (answer leak);
  claims must be supported by cited transcript segments; planted mistakes come only from `misconceptions`.
  Fail → regenerate once → safe template.
- **Grounding**: analogies stay accurate to `coreIdea`; never invent facts outside the lecture.

## Human-in-the-loop (TA)

Escalate and pause that concept (state checkpointed in DB; use Mastra suspend/resume if available) when:
grader confidence < 0.5, the student disputes a grade, 3 turns with no score progress (impasse), or the
student flags a wrong fact. The TA at `/ta` sees the trace, can override the score, inject guidance
for Clueless, and resume. The session moves to the next concept meanwhile. `/ta` also shows class-wide gaps.

## Evals + observability

Every agent step → `AgentTrace` (Tiger Data). `npm run eval` replays `evals/golden/*.json`
conversations and reports: answer-leak rate, injection-refusal rate, planted-mistake detection
accuracy, grade agreement with expected, escalation precision, latency p50/p95, tokens per turn.
Show the eval table in the pitch.

## Rules

- Clueless replies are spoken: **max 2 short sentences, never explains the answer**. Planted mistakes
  are said with total confidence. Always plant one on concept 1. Max 1 per concept, max 4 turns per concept.
- Stuck = "I don't know"/similar, the same fact missed twice, or fell for a planted mistake →
  `analogy_hint` (max 1 per concept), then ask them to re-explain.
- Bandit: Thompson sampling, Beta per arm; reward = 1 if the next score on that concept rises ≥0.2.
- Status thresholds: mastery <0.4 red, <0.75 yellow, else green.
- The demo must never die: `NEXT_PUBLIC_MOCK_API=true` mocks the API, no `DATABASE_URL` → in-memory db,
  TTS failure → `speechSynthesis`, offline → cached `naiveQuestions`. Never run ingest live in the demo.
- Turn latency target < 2.5s. Use the fast Gemini model and keep prompts tight.

## Milestones

H2 scaffold + shared files · H12 **full loop works end-to-end** (onboarding, streaming, guardrails) ·
H12–16 hints + bandit, TA escalation, traces · H16–19 evals, privacy controls, polish ·
H21 code freeze, rehearse, record backup video, post on Devpost + socials.
