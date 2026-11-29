// Checks that saved reading settings load safely: defaults, the old on/off format, and bad values.
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_READING, loadReading } from "./reading";

function storage(items: Record<string, string>) {
  vi.stubGlobal("localStorage", { getItem: (k: string) => items[k] ?? null, setItem: vi.fn() });
}
afterEach(() => vi.unstubAllGlobals());

describe("loadReading", () => {
  it("falls back to the defaults when nothing is saved", () => {
    storage({});
    expect(loadReading()).toEqual(DEFAULT_READING);
  });

  it("carries over the old on/off choices", () => {
    storage({ "clueless:reading": JSON.stringify(["largeText", "spacedText", "contrast"]) });
    expect(loadReading()).toEqual({ size: 1.25, letter: 0.05, line: 1.55, contrast: 2, font: true });
  });

  it("keeps saved values inside the slider ranges", () => {
    storage({ "clueless:reading-v2": JSON.stringify({ size: 9, letter: -1, line: "big", contrast: 7, font: "yes" }) });
    expect(loadReading()).toEqual({ size: 1.75, letter: 0, line: 1.55, contrast: 0, font: false });
  });

  it("ignores broken data", () => {
    storage({ "clueless:reading-v2": "{not json" });
    expect(loadReading()).toEqual(DEFAULT_READING);
  });
});
