# What Clueless is

Clueless is a classmate who missed the lecture. You explain the lecture to it out loud, and it asks naive questions. Now and then it states a wrong idea with total confidence to see whether you catch it. Every answer is graded against what the lecturer actually said, and the session ends with a gap report: which concepts you've got, which you haven't, and the part of the recording to rewatch.

Teaching something is a quick way to find out what you don't understand, and a confident wrong claim is a fair test of whether you really know it.

# How a turn works

A turn is a Mastra workflow. The student's words are screened first, so unsafe or off-topic input never reaches the model. A lecture search then finds the passages the lecturer spoke about this, with timestamps. Two Gemini agents run at the same time: a grader that marks each key fact and cites those passages, and Clueless, which writes a reply for every move the turn could end up making. Plain TypeScript picks the move, so the teaching rules (one planted mistake per concept, at most four turns) stay predictable. Running the agents in parallel keeps a turn to about a second.

# Where things live

- `src/app`: pages and API routes (Next.js App Router).
- `src/components`: the interface.
- `src/mastra`: the agents, the turn and ingest workflows, and the lecture search tool.
- `src/shared`: the API contract and the teaching rules. The server and the offline engine both use it, so a session behaves the same with or without a connection.
- `src/lib`: storage, accounts, chat and browser helpers.
- `src/guardrails`: input screening and the check that replies never give the answer away.
- `ml-service`: a Python service for knowledge tracing, lecture chapters and choosing how to phrase answers.
- `db/schema.sql`: the Postgres (Tiger Data) schema. Teaching events are a hypertable, so progress over time is a cheap query.

# Data and privacy

Signed-in learners' sessions and chats are saved. Guests can use everything, but their sessions and chats stay in server memory for a few hours and are never written to the database. People can export or delete their own data from the privacy page.

# Why it keeps working

The demo has to survive bad conditions. If the database is down, the app carries on in memory. If ElevenLabs fails, the browser speaks instead. If Gemini is slow, a second identical request is sent and the faster one wins; if it fails, a keyword grader takes over. With no connection at all, the browser runs the whole session on the device.
