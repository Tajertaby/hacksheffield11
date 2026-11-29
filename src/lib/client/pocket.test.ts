import { describe, expect, it } from "vitest";
import { isRepeatCommand, isTutorHelpCommand } from "./pocket";

describe("isRepeatCommand", () => {
  it("matches short repeat requests", () => {
    for (const t of ["say that again", "Repeat", "repeat that?", "what?", "pardon", " Say it again "]) {
      expect(isRepeatCommand(t)).toBe(true);
    }
  });
  it("ignores real explanations", () => {
    expect(isRepeatCommand("what happens is the key gets hashed")).toBe(false);
    expect(isRepeatCommand("sorry, I meant the bucket index")).toBe(false);
  });
});

describe("spoken tutor requests", () => {
  it("recognizes short requests and dictation punctuation", () => {
    for (const text of [
      "Help me understand this idea.",
      "help me understan this idea",
      "Could you help me understand this idea, please?",
    ]) {
      expect(isTutorHelpCommand(text)).toBe(true);
    }
  });
  it("keeps longer explanations in the teaching conversation", () => {
    expect(isTutorHelpCommand("Examples help me understand this idea.")).toBe(false);
    expect(isTutorHelpCommand("Help me understand this idea of hashing keys into buckets.")).toBe(false);
  });
});
