import { describe, expect, it, vi } from "vitest";
import { MemoryDb } from "@/lib/db/memory";
import { demoPack } from "@/shared/fixtures/demo-pack";

const db = new MemoryDb();
let owner: { id: string; signedIn: boolean } | null = { id: "anon-live", signedIn: false };
vi.mock("@/lib/db", () => ({ getDb: () => db, getGuestDb: () => db }));
vi.mock("@/lib/auth/limits", () => ({ ownerFor: async () => owner }));

const { GET, DELETE } = await import("./route");
const read = async () => (await GET(new Request("http://localhost/api/progress"))).json();

describe("GET /api/progress", () => {
  it("shows a lecture as soon as someone teaches it, and updates as they go", async () => {
    expect((await read()).lectures).toEqual([]);

    const session = await db.createSession("anon-live", demoPack.lectureId);
    const concept = demoPack.concepts[0];
    const base = { sessionId: session.sessionId, userId: "anon-live", lectureId: demoPack.lectureId };
    await db.logTeachEvent({
      ...base,
      time: new Date().toISOString(),
      conceptId: concept.id,
      eventType: "explained",
      score: 0.9,
    });
    await db.logTeachEvent({
      ...base,
      time: new Date().toISOString(),
      conceptId: concept.id,
      eventType: "caught_mistake",
      score: 1,
    });

    const { lectures } = await read();
    expect(lectures).toHaveLength(1);
    expect(lectures[0]).toMatchObject({ lectureId: demoPack.lectureId, sessions: 1, mistakesCaught: 1 });
    expect(lectures[0].concepts.find((c: { conceptId: string }) => c.conceptId === concept.id).mastery).toBe(0.9);
  });

  it("only shows the asker's own practice", async () => {
    owner = { id: "anon-someone-else", signedIn: false };
    expect((await read()).lectures).toEqual([]);
    owner = null;
    expect((await GET(new Request("http://localhost/api/progress"))).status).toBe(400);
  });
});

describe("DELETE /api/progress (remove a lecture from history)", () => {
  const removeLecture = (lectureId: string, headers: Record<string, string> = { "x-clueless-account": "1" }) =>
    DELETE(new Request(`http://localhost/api/progress?lectureId=${lectureId}`, { method: "DELETE", headers }));

  it("removes only that lecture, only for the asker", async () => {
    owner = { id: "anon-remove", signedIn: false };
    const other = { ...demoPack, lectureId: "other-lecture", title: "Other" };
    await db.saveStudyPack(other);
    for (const lectureId of [demoPack.lectureId, other.lectureId]) await db.createSession("anon-remove", lectureId);
    await db.createSession("anon-bystander", demoPack.lectureId);

    expect((await removeLecture(demoPack.lectureId, {})).status).toBe(400); // needs the header
    const res = await removeLecture(demoPack.lectureId);
    expect((await res.json()).deleted.sessions).toBe(1);

    const { lectures } = await read();
    expect(lectures.map((l: { lectureId: string }) => l.lectureId)).toEqual(["other-lecture"]);
    expect(await db.listPractisedLectures("anon-bystander")).toHaveLength(1);
  });
});
