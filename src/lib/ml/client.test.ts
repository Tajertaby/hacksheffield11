import { afterEach, describe, expect, it, vi } from "vitest";
import { chapterize, forgetUser, mlEnabled, pickArm, traceMastery } from "./client";

const events = [{ time: "2026-11-28T10:00:00Z", conceptId: "hashing", eventType: "explained", score: 0.9 }];

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("ML service client", () => {
  it("does nothing without ML_SERVICE_URL (the app keeps its TypeScript logic)", async () => {
    vi.stubEnv("ML_SERVICE_URL", "");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect(mlEnabled()).toBe(false);
    expect(await traceMastery(events)).toBeNull();
    expect(await pickArm("u1", ["general:short"])).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("calls the service with camelCase JSON when it's configured", async () => {
    vi.stubEnv("ML_SERVICE_URL", "http://ml.test:8000");
    const fetch = vi.fn(async () => Response.json({ concepts: [], readiness: 0.5, reviewNext: [] }));
    vi.stubGlobal("fetch", fetch);
    expect(await traceMastery(events)).toEqual({ concepts: [], readiness: 0.5, reviewNext: [] });
    const [url, init] = fetch.mock.calls[0] as unknown as [URL, RequestInit];
    expect(String(url)).toBe("http://ml.test:8000/mastery");
    expect(JSON.parse(String(init.body))).toEqual({ events });
  });

  it("falls back (null, no throw) when the service is down, errors or is slow", async () => {
    vi.stubEnv("ML_SERVICE_URL", "http://ml.test:8000");
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new TypeError("fetch failed"))),
    );
    expect(await pickArm("u1", ["general:short"])).toBeNull();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ error: { code: "x" } }, { status: 500 })),
    );
    expect(await chapterize([{ start: 0, end: 5, text: "hello" }])).toBeNull();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new DOMException("timed out", "TimeoutError"))),
    );
    expect(await forgetUser("u1")).toBeNull();
  });

  it("skips the call entirely when there's nothing to analyse", async () => {
    vi.stubEnv("ML_SERVICE_URL", "http://ml.test:8000");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect(await traceMastery([])).toBeNull();
    expect(await chapterize([])).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});
