import { describe, expect, it } from "vitest";
import { MemoryChatStore, titleFrom } from "./store";

describe("saved Ask AI chats", () => {
  it("saves both sides of a conversation in order", async () => {
    const store = new MemoryChatStore();
    const id = await store.createThread("anon-1", "Big-O");
    await store.addMessage(id, "user", "What is Big-O?");
    await store.addMessage(id, "assistant", "A way to describe growth.");
    const thread = await store.getThread("anon-1", id);
    expect(thread?.messages.map((m) => m.role)).toEqual(["user", "assistant"]);
    expect((await store.listThreads("anon-1")).map((t) => t.title)).toEqual(["Big-O"]);
  });

  it("never shows or deletes someone else's chat", async () => {
    const store = new MemoryChatStore();
    const id = await store.createThread("acct-a", "Private");
    expect(await store.getThread("acct-b", id)).toBeNull();
    expect(await store.listThreads("acct-b")).toEqual([]);
    expect(await store.deleteThread("acct-b", id)).toBe(false);
    expect(await store.deleteThread("acct-a", id)).toBe(true);
  });

  it("titles a chat from its first question", () => {
    expect(titleFrom("  How do\n hash maps work? ")).toBe("How do hash maps work?");
    expect(titleFrom("x".repeat(100))).toHaveLength(58);
  });
});
