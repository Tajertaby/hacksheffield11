import { afterEach, describe, expect, it, vi } from "vitest";

const accountFor = vi.fn();
const query = vi.fn();
vi.mock("@/lib/auth/account", () => ({
  accountFor: (...a: unknown[]) => accountFor(...a),
  accountPool: () => ({ query }),
}));

const { GET } = await import("./route");
const today = new Date().toISOString().slice(0, 10);

afterEach(() => {
  accountFor.mockReset();
  query.mockReset();
});

describe("GET /api/friends/daily", () => {
  it("needs a signed-in learner", async () => {
    accountFor.mockResolvedValue(null);
    expect((await GET(new Request("http://localhost/api/friends/daily"))).status).toBe(401);
  });

  it("returns 14 days, you first, friends by points, and zeros for quiet days", async () => {
    accountFor.mockResolvedValue({ id: "acct-me", username: "me" });
    query.mockResolvedValue({
      rows: [
        { username: "me", self: true, day: today, points: 40 },
        { username: "quiet", self: false, day: null, points: 0 },
        { username: "busy", self: false, day: today, points: 120 },
      ],
    });
    const data = await (await GET(new Request("http://localhost/api/friends/daily"))).json();
    expect(data.days).toHaveLength(14);
    expect(data.days.at(-1)).toBe(today);
    expect(data.people.map((p: { username: string }) => p.username)).toEqual(["me", "busy", "quiet"]);
    expect(data.people[0].points.at(-1)).toBe(40);
    expect(data.people[2].points.every((v: number) => v === 0)).toBe(true);
  });
});
