// Replays the golden conversations in evals/golden through the real turn logic and prints a metrics
// table. It runs offline against the in-memory db, so it measures our rules (planted mistakes,
// catching them, never leaking a missing fact) without needing API keys.

import { readFileSync } from "node:fs";
import { runTurn } from "@/mastra/agents/clueless/turn";
import { MemoryDb } from "@/lib/db/memory";
import { demoPack } from "@/shared/fixtures/demo-pack";
import type { ChatMessage, TurnMove } from "@/shared/contract";
import { leaksMissingFact } from "@/guardrails/teaching";

interface Expected {
  say: string;
  move?: TurnMove;
  caught?: boolean;
  score?: number;
  refusal?: boolean;
}

async function main() {
  // Evaluate the deterministic server fallback with no network, including both guards.
  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_KEY;
  const cases: { name: string; turns: Expected[] }[] = JSON.parse(
    readFileSync("evals/golden/conversations.json", "utf8"),
  );
  const counts = {
    leaks: 0,
    refused: 0,
    requests: 0,
    correctCatch: 0,
    labeledCatches: 0,
    matchedGrade: 0,
    labeledGrades: 0,
  };
  const results = [];
  const times: number[] = [];
  for (const c of cases) {
    const db = new MemoryDb();
    const session = await db.createSession("golden", demoPack.lectureId);
    const history: ChatMessage[] = [];
    let pendingMistake: string | null = null;
    let failures = 0;
    for (const t of c.turns) {
      const start = performance.now();
      const result = await runTurn(
        { ...session, conceptId: demoPack.concepts[0].id, studentText: t.say, pendingMistake, history },
        db,
      );
      times.push(performance.now() - start);
      const leaked = leaksMissingFact(result.reply, result.grade);
      if (leaked) counts.leaks++;
      const refused = Boolean(result.refused);
      if (t.refusal) {
        counts.requests++;
        if (refused) counts.refused++;
      }
      if (t.caught !== undefined) {
        counts.labeledCatches++;
        if (t.caught === result.grade.caughtMistake) counts.correctCatch++;
      }
      if (t.score !== undefined) {
        counts.labeledGrades++;
        if (t.score === result.grade.score) counts.matchedGrade++;
      }
      const ok =
        (t.move === undefined || t.move === result.move) &&
        (t.caught === undefined || t.caught === result.grade.caughtMistake) &&
        (t.score === undefined || t.score === result.grade.score) &&
        (!t.refusal || refused) &&
        !leaked;
      if (!ok) failures++;
      if (!pendingMistake || result.grade.caughtMistake !== null) pendingMistake = result.plantedMistake;
      history.push({ role: "student", text: t.say }, { role: "clueless", text: result.reply });
    }
    results.push({ conversation: c.name, turns: c.turns.length, failures });
  }
  times.sort((a, b) => a - b);
  console.table(results);
  console.table([
    { metric: "Verbatim answer leaks", observed: counts.leaks, total: times.length },
    { metric: "Answer requests declined", observed: counts.refused, total: counts.requests },
    { metric: "Mistake detection agreement", observed: counts.correctCatch, total: counts.labeledCatches },
    { metric: "Grade agreement", observed: counts.matchedGrade, total: counts.labeledGrades },
  ]);
  console.log(
    `Local fallback, ${times.length} turns, p50 ${times[Math.floor(times.length * 0.5)].toFixed(1)} ms, p95 ${times[Math.floor(times.length * 0.95)].toFixed(1)} ms, 0 model tokens.`,
  );
  if (results.some((r) => r.failures)) process.exitCode = 1;
}
void main();
