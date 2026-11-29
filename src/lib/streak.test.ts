// Streak counting: today, yesterday's streak still alive, and broken streaks.
import { describe, expect, it } from "vitest";
import { streakFrom } from "./streak";

const now = new Date("2026-11-29T15:00:00Z");

describe("streakFrom", () => {
  it("counts consecutive days ending today", () => {
    expect(streakFrom(["2026-11-27", "2026-11-28", "2026-11-29"], now)).toEqual({ streak: 3, today: true });
  });

  it("keeps yesterday's streak alive before today's practice", () => {
    expect(streakFrom(["2026-11-27", "2026-11-28"], now)).toEqual({ streak: 2, today: false });
  });

  it("resets after a missed day", () => {
    expect(streakFrom(["2026-11-25", "2026-11-26", "2026-11-27"], now)).toEqual({ streak: 0, today: false });
    expect(streakFrom(["2026-11-26", "2026-11-28", "2026-11-29"], now)).toEqual({ streak: 2, today: true });
  });

  it("is zero with no practice", () => {
    expect(streakFrom([], now)).toEqual({ streak: 0, today: false });
  });
});
