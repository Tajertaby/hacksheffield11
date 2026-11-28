import { describe, expect, it } from "vitest";
import { isRepeatCommand } from "./pocket";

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
