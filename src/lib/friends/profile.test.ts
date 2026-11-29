// Checks how a friend's lecture preview turns best scores into red, yellow and green.

import { describe, expect, it } from "vitest";
import { previewConcepts } from "./profile";

describe("previewConcepts", () => {
  it("keeps lecture order and marks ideas they haven't explained yet", () => {
    const concepts = [
      { id: "a", name: "Latency" },
      { id: "b", name: "Throughput" },
      { id: "c", name: "Jitter" },
      { id: "d", name: "Loss" },
    ];
    const best = new Map([
      ["a", 0.9],
      ["b", 0.5],
      ["c", 0.1],
    ]);
    expect(previewConcepts(concepts, best)).toEqual([
      { name: "Latency", status: "green" },
      { name: "Throughput", status: "yellow" },
      { name: "Jitter", status: "red" },
      { name: "Loss", status: "untouched" },
    ]);
  });
});
