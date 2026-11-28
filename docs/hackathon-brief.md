# HackSheffield11 — Brief (reference for building Clueless)

Sources: the HackSheffield11 opening slides (67 pages, PDF), the challenge text (Directions, Levels
1–3), and the team's original idea notes. Condensed for reference. CLAUDE.md is the build plan.

## Event

- 24 hours, at The Diamond, Sheffield. Main hacker space: Computer Room 5. Quiet space: Workroom 2
  (rest allowed, **no sleeping** in the building). No eating in hacker spaces or lecture theatres.
- Schedule on hacksheffield.uk. Updates are posted on the Discord.
- HackathonsUK + Major League Hacking codes of conduct apply.
- Hackathon study (Durham/Oxford researchers) is measuring belonging, employability and skills.

## Theme: "Off The Grid"

Five sub-themes:

- **Physical**: take something locked to a grid and set it free.
- **Wilderness**: tools for places with no signal, no power, limited resources.
- **Disconnect**: technology that wants less of your attention, not more.
- **Privacy**: going dark; tools that shrink your footprint.
- **Local-First**: sever the link to the cloud. Your data, your device, your network.

## Prizes (confirmed in the slides)

- **Top prizes**: 1st Sony XM5 headphones · 2nd £100 Amazon gift card (TPP) · 3rd Keychron C2 Pro keyboard.
- **Best Representation of Theme**: captures the theme in a creative way.
- **SWICS Most Inclusive Hack**: promotes diversity, equality and inclusion. Judged on
  **real-world impact, accessible design, overall creativity**. Prize: Logitech G305 per member.
- **OpenAI Student Collective AI Track, "AI for Everyday Access"**: pick a real barrier someone
  faces in everyday life and build an AI tool that helps them past it. Prize: 6 months ChatGPT Pro.
- **Most Unique Tech Stack**: tools that "have no business being there" (e.g. spreadsheet as a
  database). Must run, fit the theme, and the odd tool must be central. Prize: custom trophies.
- **Best Newcomer**: ≥50% of the team at their first hackathon.
- **People's Choice**: most-liked project on Devpost.
- **Publicity Champion**: best social post, in #best-video-competition on Discord.
- **Best Meme**: most-reacted meme in #memes-and-off-topic (keep it PG).
- **ShefESH CTF + scavenger hunt**: individual, hs11.shefesh.com, kickoff 14:00 in WR1.
- Partners include Reply, Hackathons UK, MLH. The MLH slide is image-only, so **sponsor tech
  prizes (Gemini, Mastra, Tiger Data, ElevenLabs) are unconfirmed**. Check Devpost.

## Challenge (Reply) — Level 1: pick a direction

**Direction 1, Teaching.** Understanding what students haven't grasped, adapting explanations,
materials for different learners, without replacing human judgment. Examples: instant Q&A on
lecture content after class; turning last year's slides into a draft for the updated course; a
digital-twin lecturer available 24/7; a prerequisite knowledge graph that traces a struggle in an
advanced topic back to the foundational concept the student missed.

**Direction 2, Learning.** Understanding why you're wrong, mental models that hold up, knowing
when you actually know something. Examples: practice questions that adapt to what you keep getting
wrong; **oral exam simulation with a tutor that pushes back when reasoning is shaky**; **a coach
tied to official slides/textbooks that gives targeted hints, cites the exact reading or lecture
timestamp, and refuses to give the final answer**.

**Direction 3, Assessment.** Reveal what you actually know. Examples: essay feedback that explains
why an argument fails; **a readiness check showing which gaps still matter**; **adversarial
reverse-testing: students find and fix subtle bugs in plausible AI-generated solutions**; a dynamic
AI oral defence that tests edge cases and changes constraints on the fly.

**Level 1 pro tips.** Start from your own experience. Be specific (one course, one exam, one
moment). "Would this still work without AI?" If yes, you don't need AI; if no, make that argument.
**Name the risks**: who owns the student data, what if the tool goes down the night before an
exam, which students lack reliable access.

## Level 2 — required

- **A live interaction loop**: the user engages in real time.
- **Domain logic and state awareness**: the system enforces domain rules and knows the interaction state.
- **Rules and guardrails**: enforced by the system, not an off-the-shelf wrapper.

Two tracks, pick one. **Track A, full-stack** (ours; e.g. React, Next.js, FastAPI, Node, Python):

- Real-time interface and streaming (streaming APIs or WebSockets).
- Architecture and state management: session tracking, clear API contracts, modular backend.
- Context-driven behaviour and guardrail pipeline: validation middleware / programmatic checks that
  adjust persona, tone and rules by user state; mitigate hallucinations and prompt injection.
- Production-minded engineering: clean modular code, environment reproducibility, API error
  handling, deployment readiness.

Track B is no-code/low-code orchestration platforms.

**Reference architecture**: UI → agent orchestrator (plan → act → observe loop, step budget, state,
routing; hands over to a human when the budget runs out or it's unsure) → LLM. Plus a versioned
system prompt (role, goal, rules, procedure, output format), guardrails (input/output checks,
refusal rules), tools (e.g. search_notes via RAG, generate_exercise, grade_answer, schedule_review,
notify), memory (structured learner profile + conversation history), and logs/evaluation (every
step traced, turned into a test set). "A prompt can be talked around; a check in code cannot."
Minimum real agent: orchestrator + LLM + one tool + memory.

## Level 3 — optional, to stand out

1. **Multi-agent orchestration and specialisation**: e.g. a user-facing agent, a supervisor
   monitoring strategy, a domain-logic validator, a retrieval specialist.
2. **Dynamic scenario adaptation and mode-switching**: detect shifting user trajectories and pivot
   in real time: tighten constraints, play devil's advocate, introduce edge cases, de-escalate
   complexity at a dead end.
3. **Human-in-the-loop and escalation**: state checkpointing and interrupts that yield to a human
   (professor, TA, advisor). Triggers: ambiguous edge cases, high-stakes decisions (formal
   grading/flagging), repeated circular impasses, low confidence. The human can inspect intermediate
   reasoning, inject guidance, override decisions and resume.
4. **Automated evaluation and observability**: measure response fidelity, guardrail adherence,
   latency/token efficiency; telemetry or feedback loops that let the harness critique itself, retry
   failed tool calls, or output structured session-quality analytics.

## Team's original idea notes (pre-Clueless, "UnGrid Lecture")

Pain points from the team's own lectures: Encore recordings have no labelled sections or
timestamps; live tutorials aren't recorded; slides arrive late (against the 24-hour advance
policy) and are read out without deeper explanation or examples; teaching is one-size-fits-all.
Ideas kept for Clueless: auto-timestamped sections, concept map coloured by mastery, Socratic tutor
that never gives the answer, voice-first "Disconnect" mode, local-first offline cache,
accessibility (dyslexia font, high contrast, keyboard navigation), personalised analogies by
interest. Ideas not yet used: Tutorial Capture mode (record + whiteboard photos), photo of
handwritten working diagnosed by Gemini vision, "24h policy" primer from just a topic title.
Original demo hook: photo of handwritten notes + 2-min lecture clip → timestamps + concept map →
voice Socratic question.
