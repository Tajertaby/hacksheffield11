// Offline mode promises to behave exactly like the server when the server has no LLM.
// Drive the same script through both and compare every turn and the final report.
import { beforeAll, describe, expect, it } from "vitest";
import { MemoryDb } from "@/lib/db/memory";
import { localCreateSession, localReport, localTurn } from "@/lib/client/local-engine";
import { runTurn } from "@/mastra/agents/clueless/turn";
import type { ChatMessage, TurnRequest, TurnResponse } from "./contract";
import { demoPack } from "./fixtures/demo-pack";

const SCRIPT = [
  "A hash function turns a key into an integer.",
  "No, that's wrong, they aren't sorted. The index is the hash modulo the number of buckets and lookup is O(1) on average.",
  "A collision is when two different keys map to the same bucket.",
  "Separate chaining stores a list of entries in each bucket.",
  "yeah exactly",
  "um",
  "Load factor is the number of entries divided by the number of buckets.",
  "I'm not sure",
];

/** Plays the script like the teach page does: tracks concept, pending mistake and per-concept history. */
async function play(turn: (req: TurnRequest) => Promise<TurnResponse> | TurnResponse, sessionId: string) {
  let conceptId = demoPack.concepts[0].id;
  let pendingMistake: string | null = null;
  let history: ChatMessage[] = [];
  const out: TurnResponse[] = [];
  for (let i = 0; i < 20; i++) {
    const studentText = SCRIPT[i] ?? "um";
    const res = await turn({
      sessionId,
      userId: "u1",
      lectureId: demoPack.lectureId,
      conceptId,
      studentText,
      history,
      pendingMistake,
    });
    out.push(res);
    if (res.move === "session_complete") break;
    pendingMistake = res.plantedMistake;
    history = [...history, { role: "student", text: studentText }, { role: "clueless", text: res.reply }];
    if (res.nextConceptId) {
      conceptId = res.nextConceptId;
      history = [];
    }
  }
  return out;
}

beforeAll(() => {
  delete process.env.GEMINI_API_KEY;
});

describe("offline engine ↔ server parity", () => {
  it("gives the same moves, replies, grades and report", async () => {
    const db = new MemoryDb();
    const serverSession = await db.createSession("u1", demoPack.lectureId);
    const server = await play((req) => runTurn(req, db), serverSession.sessionId);

    const localSession = localCreateSession("u1", demoPack.lectureId);
    const local = await play((req) => localTurn(demoPack, req), localSession.sessionId);

    for (const response of server) {
      expect(response.turnId).toBeTruthy();
      expect(response.citations).toEqual([]);
      expect(response.grade.confidence).toBeNull();
    }
    expect(server).toHaveLength(local.length);
    local.forEach((turn, i) => expect(server[i]).toMatchObject(turn));
    expect(server.at(-1)?.move).toBe("session_complete");

    const serverReport = (await db.getGapReport(serverSession.sessionId))!;
    const offlineReport = localReport(demoPack, localSession.sessionId);
    expect({ ...offlineReport, sessionId: "" }).toEqual({ ...serverReport, sessionId: "" });
  });
});
