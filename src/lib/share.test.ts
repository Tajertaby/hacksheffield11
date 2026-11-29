// Shared-result links: round trip, and damaged or tampered codes are rejected.
import { describe, expect, it } from "vitest";
import { decodeResult, encodeResult, resultLine } from "./share";

const sample = { title: "How Hash Maps Work", caught: 3, planted: 4, score: 82 };

describe("shared results", () => {
  it("round-trips through a link-safe code", () => {
    const code = encodeResult(sample);
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeResult(code)).toEqual(sample);
  });

  it("rejects damaged codes and impossible numbers", () => {
    expect(decodeResult("not-a-code")).toBeNull();
    expect(decodeResult(encodeResult({ ...sample, caught: 5 }))).toBeNull();
    expect(decodeResult(encodeResult({ ...sample, title: "   " }))).toBeNull();
  });

  it("clamps the score and trims long titles", () => {
    const r = decodeResult(encodeResult({ ...sample, score: 250, title: "x".repeat(200) }));
    expect(r?.score).toBe(100);
    expect(r?.title).toHaveLength(80);
  });

  it("reads naturally", () => {
    expect(resultLine(sample)).toBe("Caught 3 of 4 planted mistakes · 82% understood");
    expect(resultLine({ ...sample, caught: 1, planted: 1 })).toBe("Caught 1 of 1 planted mistake · 82% understood");
  });
});
