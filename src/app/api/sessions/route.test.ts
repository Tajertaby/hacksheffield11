import { afterEach, describe, expect, it, vi } from "vitest";

const accountFor = vi.fn();
const query = vi.fn();
vi.mock("@/lib/auth/account", () => ({
  accountFor: (...a: unknown[]) => accountFor(...a),
  accountPool: () => ({ query }),
}));

const { POST } = await import("./route");

const start = (userId = "anon-user-1") =>
  POST(
    new Request("http://localhost/api/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ userId, lectureId: "demo-hash-maps" }),
    }),
  );

afterEach(() => {
  accountFor.mockReset();
  query.mockReset();
  vi.restoreAllMocks();
});

describe("POST /api/sessions with accounts", () => {
  it("keeps teaching signed out when the account lookup fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    accountFor.mockRejectedValue(new Error("connection refused"));
    const res = await start();
    expect(res.status).toBe(200);
    const s = await res.json();
    expect(s.userId).toBe("anon-user-1");
    expect(s.sessionId).not.toMatch(/^acct-/);
  });

  it("falls back to a signed-out session if saving the account session fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    accountFor.mockResolvedValue({ id: "acct-1", username: "sam" });
    query.mockRejectedValue(new Error("insert failed"));
    const res = await start();
    expect(res.status).toBe(200);
    expect((await res.json()).sessionId).not.toMatch(/^acct-/);
  });

  it("creates an account session when signed in", async () => {
    accountFor.mockResolvedValue({ id: "acct-1", username: "sam" });
    query.mockResolvedValue({ rows: [{ created_at: "2026-11-28T00:00:00Z" }] });
    const s = await (await start()).json();
    expect(s.sessionId).toMatch(/^acct-/);
    expect(s.userId).toBe("acct-1");
  });

  it("requires sign-in for an account user id, but says 503 if accounts are down", async () => {
    accountFor.mockResolvedValue(null);
    expect((await start("acct-someone")).status).toBe(401);
    vi.spyOn(console, "error").mockImplementation(() => {});
    accountFor.mockRejectedValue(new Error("down"));
    expect((await start("acct-someone")).status).toBe(503);
  });
});
