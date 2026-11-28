import { describe, expect, it } from "vitest";
import { formatTime, masteryStatus } from "./contract";

describe("masteryStatus", () => {
  it("uses the <0.4 red / <0.75 yellow / else green thresholds", () => {
    expect([0, 0.39, 0.4, 0.749, 0.75, 1].map(masteryStatus)).toEqual([
      "red",
      "red",
      "yellow",
      "yellow",
      "green",
      "green",
    ]);
  });
});

describe("formatTime", () => {
  it("formats seconds as m:ss for rewatch links", () => {
    expect([0, 5, 65, 760, 59.9, 3600].map(formatTime)).toEqual(["0:00", "0:05", "1:05", "12:40", "0:59", "60:00"]);
  });
});
