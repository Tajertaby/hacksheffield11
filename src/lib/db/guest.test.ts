import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as sessionsPost } from "@/app/api/sessions/route";
import { POST as turnPost } from "@/app/api/turn/route";
import { GET as reportGet } from "@/app/api/report/route";
import { demoPack } from "@/shared/fixtures/demo-pack";
import type { TeachEvent } from "@/shared/contract";
import { getDb } from ".";
import { GUEST_TTL_MS, GuestDb } from "./guest";
import { MemoryDb } from "./memory";

const event = (sessionId: string, over: Partial<TeachEvent> = {}): TeachEvent => ({
  time: new Date().toISOString(),
  sessionId,
  userId: "guest",
  lectureId: demoPack.lectureId,
  conceptId: demoPack.concepts[0].id,
  eventType: "explained",
  score: 0.8,
  ...over,
});

/** A main db that records every write, so tests can assert guests never reach it. */
function spiedMain() {
  const main = new MemoryDb();
  const writes = { createSession: vi.spyOn(main, "createSession"), logTeachEvent: vi.spyOn(main, "logTeachEvent") };
  return { main, writes };
}

describe("GuestDb", () => {
  it("never writes a guest's session or events to the main db", async () => {
    const { main, writes } = spiedMain();
    const guest = new GuestDb(() => main);
    const s = await guest.createSession("guest", demoPack.lectureId);
    await guest.logTeachEvent(event(s.sessionId));

    expect(writes.createSession).not.toHaveBeenCalled();
    expect(writes.logTeachEvent).not.toHaveBeenCalled();
    expect(await main.getSession(s.sessionId)).toBeNull();
    expect(await guest.getSessionEvents(s.sessionId)).toHaveLength(1);
  });

  it("builds the report from memory, using the lecture from the main db", async () => {
    const { main } = spiedMain();
    const guest = new GuestDb(() => main);
    const s = await guest.createSession("guest", demoPack.lectureId);
    await guest.logTeachEvent(event(s.sessionId, { score: 0.9 }));
    const report = await guest.getGapReport(s.sessionId);
    expect(report?.concepts[0].mastery).toBe(0.9);
  });

  it("ignores events for sessions it didn't create", async () => {
    const { main } = spiedMain();
    const saved = await main.createSession("someone", demoPack.lectureId);
    const guest = new GuestDb(() => main);
    await guest.logTeachEvent(event(saved.sessionId));
    expect(await main.getSessionEvents(saved.sessionId)).toEqual([]);
  });

  it("forgets guest sessions after the TTL", async () => {
    let now = Date.now();
    const guest = new GuestDb(
      () => new MemoryDb(),
      () => now,
    );
    const old = await guest.createSession("guest", demoPack.lectureId);
    now += GUEST_TTL_MS + 1;
    await guest.createSession("guest", demoPack.lectureId);
    expect(await guest.getSession(old.sessionId)).toBeNull();
  });
});

describe("API: signed-out sessions aren't saved", () => {
  beforeEach(() => {
    delete process.env.DATABASE_URL;
    delete process.env.GEMINI_API_KEY;
    delete (globalThis as { __cluelessDb?: unknown }).__cluelessDb;
    delete (globalThis as { __cluelessGuestDb?: unknown }).__cluelessGuestDb;
    vi.spyOn(console, "log").mockImplementation(() => {});
  });
  const post = (url: string, body: unknown) => new Request(url, { method: "POST", body: JSON.stringify(body) });

  it("keeps the session and its turns out of the main db, but the report still works", async () => {
    const res = await sessionsPost(post("http://t/api/sessions", { userId: "guest-1", lectureId: demoPack.lectureId }));
    const { sessionId } = (await res.json()) as { sessionId: string };

    const turn = await turnPost(
      post("http://t/api/turn", {
        sessionId,
        userId: "guest-1",
        lectureId: demoPack.lectureId,
        conceptId: demoPack.concepts[0].id,
        studentText: "A hash function turns a key into an integer.",
      }),
    );
    expect(turn.status).toBe(200);

    expect(await getDb().getSession(sessionId)).toBeNull();
    expect(await getDb().getSessionEvents(sessionId)).toEqual([]);
    const report = await reportGet(new Request(`http://t/api/report?sessionId=${sessionId}`));
    expect(report.status).toBe(200);
  });
});
