import { describe, expect, it, vi } from "vitest";
import { MemoryChatStore } from "@/lib/chat/store";
import { MemoryDb } from "@/lib/db/memory";
import { demoPack } from "@/shared/fixtures/demo-pack";

const db = new MemoryDb();
const chats = new MemoryChatStore();
vi.mock("@/lib/db", () => ({ getDb: () => db, getGuestDb: () => db }));
vi.mock("@/lib/chat/store", async (orig) => ({ ...(await orig()), getChatStore: () => chats }));
vi.mock("@/lib/auth/limits", () => ({ ownerFor: async () => ({ id: "anon-me", signedIn: false }) }));
vi.mock("@/lib/auth/account", () => ({
  COOKIE: "clueless_login",
  accountFor: async () => null,
  accountPool: () => ({}),
}));

const { GET, DELETE } = await import("./route");

async function seed(userId: string) {
  const s = await db.createSession(userId, demoPack.lectureId);
  await db.logTeachEvent({
    time: new Date().toISOString(),
    sessionId: s.sessionId,
    userId,
    lectureId: demoPack.lectureId,
    conceptId: demoPack.concepts[0].id,
    eventType: "explained",
    score: 0.8,
  });
  const t = await chats.createThread(userId, "Question");
  await chats.addMessage(t, "user", "What is a hash?");
}
const del = (confirm: string, headers: Record<string, string> = { "x-clueless-account": "1" }) =>
  DELETE(
    new Request("http://localhost/api/me", {
      method: "DELETE",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify({ confirm }),
    }),
  );

describe("/api/me (your data)", () => {
  it("exports practice and chats", async () => {
    await seed("anon-me");
    const data = await (await GET(new Request("http://localhost/api/me"))).json();
    expect(data.practice.sessions).toHaveLength(1);
    expect(data.practice.events[0].score).toBe(0.8);
    expect(data.chats[0].messages[0].content).toBe("What is a hash?");
  });

  it("needs the header and the typed confirmation", async () => {
    expect((await del("delete", {})).status).toBe(400);
    expect((await del("yes")).status).toBe(400);
    expect((await db.exportUserData("anon-me")).sessions).toHaveLength(1);
  });

  it("really removes the rows, and only the asker's", async () => {
    await seed("anon-other");
    const res = await del("delete");
    expect((await res.json()).deleted).toMatchObject({ sessions: 1, events: 1, chats: 1, account: false });
    expect(await db.exportUserData("anon-me")).toEqual({ sessions: [], events: [] });
    expect(await chats.listThreads("anon-me")).toEqual([]);
    expect((await db.exportUserData("anon-other")).sessions).toHaveLength(1);
    expect(await chats.listThreads("anon-other")).toHaveLength(1);
  });
});
