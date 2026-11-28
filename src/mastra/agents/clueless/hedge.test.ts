import { describe, expect, it } from "vitest";
import { hedged } from "./hedge";

const after = <T>(ms: number, v: T, signal: AbortSignal, fail = false) =>
  new Promise<T>((res, rej) => {
    const t = setTimeout(() => (fail ? rej(new Error(String(v))) : res(v)), ms);
    signal.addEventListener("abort", () => {
      clearTimeout(t);
      rej(new Error("aborted"));
    });
  });

const opts = { hedgeAfterMs: 30, timeoutMs: 200 };

describe("hedged", () => {
  it("uses the first attempt when it's fast (no hedge)", async () => {
    let calls = 0;
    const r = await hedged((s) => (calls++, after(5, "fast", s)), opts);
    expect(r).toEqual({ value: "fast", attempts: 1, winner: 1 });
    expect(calls).toBe(1);
  });

  it("hedges a slow first attempt and takes the faster second", async () => {
    let calls = 0;
    const r = await hedged((s) => after(calls++ === 0 ? 150 : 10, `attempt${calls}`, s), opts);
    expect(r.winner).toBe(2);
    expect(r.attempts).toBe(2);
  });

  it("does not hedge when the first attempt fails fast", async () => {
    let calls = 0;
    await expect(hedged((s) => (calls++, after(5, "quota", s, true)), opts)).rejects.toThrow("quota");
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toBe(1);
  });

  it("falls back to the other attempt if one fails after hedging", async () => {
    let calls = 0;
    const r = await hedged((s) => (calls++ === 0 ? after(60, "boom", s, true) : after(50, "second", s)), opts);
    expect(r.value).toBe("second");
  });

  it("rejects promptly when the second fails first and then the first fails", async () => {
    let calls = 0;
    const t = Date.now();
    await expect(
      hedged((s) => (calls++ === 0 ? after(80, "first-err", s, true) : after(10, "second-err", s, true)), opts),
    ).rejects.toThrow("first-err");
    expect(Date.now() - t).toBeLessThan(150); // well before the 200ms timeout
  });

  it("times out when both attempts are too slow", async () => {
    await expect(hedged((s) => after(1000, "slow", s), opts)).rejects.toThrow(/timed out/);
  });
});
