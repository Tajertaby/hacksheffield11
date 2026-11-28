import { describe, expect, it } from "vitest";
import { COUNTRIES, flag, toE164 } from "./countries";

describe("phone numbers at sign-up", () => {
  it("adds the country code and drops the trunk zero", () => {
    expect(toE164("GB", "07700 900123")).toBe("+447700900123");
    expect(toE164("CY", "99-123 456")).toBe("+35799123456");
    expect(toE164("US", "(415) 555-0132")).toBe("+14155550132");
  });

  it("keeps a full international number typed by the student", () => {
    expect(toE164("GB", "+30 694 123 4567")).toBe("+306941234567");
  });

  it("has unique countries with numeric calling codes", () => {
    expect(new Set(COUNTRIES.map((c) => c.iso)).size).toBe(COUNTRIES.length);
    expect(COUNTRIES.every((c) => /^\d{1,4}$/.test(c.dial))).toBe(true);
    expect(flag("GB")).toBe("🇬🇧");
  });
});
