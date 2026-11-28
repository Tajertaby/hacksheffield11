# Clueless — HackSheffield11 (24h, theme "Off The Grid")

Clueless is an AI classmate who "missed" the lecture. The student explains it **out loud**; Clueless
asks naive questions and sometimes confidently states a planted misconception to see if the student
catches it. Each explanation is graded against the real lecture → gap report (concept map
red/yellow/green + "rewatch 12:40–14:05" links). Off The Grid = voice-first "pocket mode" + study
pack cached offline.

## Stack

Next.js 15 (App Router) + TypeScript + Tailwind · Mastra (`@mastra/core`) in API routes ·
Gemini via `@ai-sdk/google` · ElevenLabs TTS · Web Speech API STT · Tiger Data (Postgres +
TimescaleDB) via `pg`. APIs change fast: check current docs before writing Mastra/AI SDK/ElevenLabs calls.

Env (`.env.local`, never commit): `GEMINI_API_KEY GEMINI_MODEL ELEVENLABS_API_KEY ELEVENLABS_VOICE_ID DATABASE_URL NEXT_PUBLIC_MOCK_API`

Commands: `npm run dev` · `npm test` (vitest) · `npx tsx scripts/migrate.ts` · `npx tsx scripts/seed.ts`

## Ownership (stay in your paths; ask the owner for changes elsewhere)

| Who             | Area                                                                                                                                | Paths                                                                                                          |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| P1 Frontend     | Scaffold, upload/teach/report pages, pocket mode, offline mode, accessibility, React Flow map, mock API                             | `src/app/**` (non-API), `src/components/**`, `src/lib/client/**`                                               |
| P2 Ingest       | Mastra workflow: audio → timestamped transcript; slides + transcript → concepts, misconceptions, naive questions                    | `src/mastra/workflows/ingest/**`, `src/app/api/lectures/route.ts`                                              |
| P3 Agent        | Clueless agent: per-turn grade → decide → speak; registers Mastra                                                                   | `src/mastra/agents/clueless/**`, `src/mastra/index.ts`, `src/app/api/turn/**`                                  |
| P4 Data + Voice | Tiger Data schema (`teach_events` hypertable + daily mastery aggregate), `Db` impl with in-memory fallback, TTS, reports, seed data | `db/**`, `src/lib/db/**`, `scripts/**`, `src/app/api/{sessions,report,tts}/**`, `src/app/api/lectures/[id]/**` |

**Shared** (change only with team agreement): `src/shared/contract.ts` (types below),
`src/shared/gemini.ts` (exports `geminiModel`), `src/shared/fixtures/demo-pack.ts` (demo "How Hash
Maps Work" pack, 3 concepts, used for mocks and tests).

## Contract (source of truth: `src/shared/contract.ts`)

```ts
Concept    { id, name, summary, keyFacts[], misconceptions[], naiveQuestions[], tStart, tEnd }
StudyPack  { lectureId, title, durationSec, transcript: {start,end,text}[], concepts[], createdAt }
TurnRequest  { sessionId, userId, lectureId, conceptId, studentText,
               history: ChatMessage[], pendingMistake: string|null }
TurnResponse { reply, move: "naive_question"|"planted_mistake"|"understood"|"session_complete",
               conceptId, nextConceptId, plantedMistake: string|null,
               grade: { factStatuses: {fact, status:"covered"|"missing"|"wrong"}[], score /*0..1*/,
                        caughtMistake: boolean|null } }
TeachEvent { time, sessionId, userId, lectureId, conceptId,
             eventType: "explained"|"missed_fact"|"caught_mistake"|"fell_for_mistake"|"understood",
             score, detail? }
GapReport  { sessionId, lectureId, mistakesPlanted, mistakesCaught,
             concepts: { conceptId, name, mastery, status:"red"|"yellow"|"green", gaps[], rewatch:{tStart,tEnd} }[] }
Db (P4, src/lib/db): saveStudyPack · getStudyPack · createSession · logTeachEvent · getGapReport
```

## API routes

`POST /api/lectures` (multipart title/slides/audio → StudyPack, P2) · `GET /api/lectures/[id]` (P4) ·
`POST /api/sessions` (P4) · `POST /api/turn` (P3) · `POST /api/tts` {text} → audio/mpeg (P4) ·
`GET /api/report?sessionId=` (P4)

## Rules

- Clueless replies are spoken: **max 2 short sentences, never explains the answer**. Planted
  mistakes are said with total confidence.
- The **decide** step is plain TypeScript, not the LLM, so the demo is predictable. LLM only grades and writes the reply.
  Always plant a mistake on concept 1. Max 1 per concept, max 4 turns per concept.
- Status thresholds: mastery <0.4 red, <0.75 yellow, else green.
- The demo must never die: `NEXT_PUBLIC_MOCK_API=true` mocks the API, no `DATABASE_URL` → in-memory db,
  TTS failure → `speechSynthesis`, offline → cached `naiveQuestions`. Never run ingest live in the demo.
- Turn latency target < 2.5s. Use the fast Gemini model and keep prompts tight.

## Milestones

H2 scaffold + shared files · H12 **full loop works end-to-end** · H18 polish ·
H21 code freeze, rehearse, record backup video.
