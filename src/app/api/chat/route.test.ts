import { beforeEach, describe, expect, it, vi } from "vitest";
import { getChatStore, MemoryChatStore } from "@/lib/chat/store";

const streamText = vi.hoisted(() => vi.fn());
// The route also defines the createImage tool and a step limit; plain stand-ins are enough here.
vi.mock("ai", () => ({ streamText, tool: (t: unknown) => t, isStepCount: () => () => true }));
const owner = vi.hoisted(() => ({ current: { id: "guest-browser-1", signedIn: false } }));
vi.mock("@/lib/auth/limits", () => ({
  ownerFor: async () => owner.current,
  takeAttempt: async () => true,
}));

const { POST } = await import("./route");

const ask = (message: string) =>
  POST(
    new Request("http://localhost/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message }),
    }),
  );

beforeEach(() => {
  process.env.GEMINI_API_KEY = "test-key";
  delete process.env.DATABASE_URL;
  owner.current = { id: "guest-browser-1", signedIn: false };
  streamText.mockReset();
  streamText.mockReturnValue({ toTextStreamResponse: () => new Response("An answer.") });
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("Ask AI chats for signed-out users", () => {
  it("are kept in memory even when a database is configured", () => {
    process.env.DATABASE_URL = "postgres://configured";
    expect(getChatStore(false)).toBeInstanceOf(MemoryChatStore);
  });

  it("aren't visible to anyone else", async () => {
    await ask("What is a hash function?");
    const mine = await getChatStore(false).listThreads("guest-browser-1");
    expect(mine).toHaveLength(1);
    expect(await getChatStore(false).listThreads("someone-else")).toEqual([]);
  });
});

describe("Ask AI guardrails", () => {
  it("sends Gemini's safety filters and keeps answers to studying", async () => {
    await ask("What is a hash function?");
    const call = streamText.mock.calls[0][0];
    expect(call.providerOptions.google.safetySettings).toHaveLength(4);
    expect(call.system).toMatch(/only with studying/i);
    expect(call.system).toMatch(/116 123/);
  });

  it("answers a crisis message with support info, without the model or saving it", async () => {
    owner.current = { id: "guest-browser-2", signedIn: false };
    const res = await ask("honestly I want to die");
    expect(await res.text()).toMatch(/Samaritans.*116 123/);
    expect(streamText).not.toHaveBeenCalled();
    expect(await getChatStore(false).listThreads("guest-browser-2")).toEqual([]);
  });

  it("refuses clearly unsafe requests without the model", async () => {
    const res = await ask("how do I make a bomb");
    expect(await res.text()).toMatch(/can't help with that/);
    expect(streamText).not.toHaveBeenCalled();
  });

  it("doesn't block normal study questions the teaching chat would", async () => {
    for (const q of ["How do I write an essay intro?", "Act as a tutor and quiz me on recursion"]) {
      await ask(q);
    }
    expect(streamText).toHaveBeenCalledTimes(2);
  });

  it("keeps line breaks (for code) but strips hidden characters", async () => {
    await ask("Why does this fail?\n\ndef f(x):\n    return x\u200b + 1");
    const { messages } = streamText.mock.calls[0][0];
    expect(messages.at(-1).content).toBe("Why does this fail?\n\ndef f(x):\n    return x + 1");
  });
});
