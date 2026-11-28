import { beforeEach, describe, expect, it, vi } from "vitest";

// In-memory stand-in for the learner_login_limits table (the only SQL this route runs itself).
const limits = new Map<string, number>();
const pool = {
  query: vi.fn(async (sql: string, params: unknown[] = []) => {
    if (sql.includes("INSERT INTO learner_login_limits")) {
      const [bucket, limit] = params as [string, number];
      const used = limits.get(bucket) ?? 0;
      if (used >= limit) return { rowCount: 0, rows: [] };
      limits.set(bucket, used + 1);
      return { rowCount: 1, rows: [{ attempts: used + 1 }] };
    }
    if (sql.includes("GREATEST(attempts-1,0)")) {
      const bucket = params[0] as string;
      if (limits.has(bucket)) limits.set(bucket, Math.max(0, limits.get(bucket)! - 1));
      return { rowCount: 1, rows: [] };
    }
    return { rowCount: 0, rows: [] }; // housekeeping DELETE, history SELECT
  }),
};
const authenticate = vi.fn();

vi.mock("@/lib/auth/account", () => ({
  COOKIE: "clueless_login",
  SESSION_SECONDS: 60,
  accountPool: () => pool,
  accountFor: vi.fn(async () => null),
  authenticate: (...a: unknown[]) => authenticate(...a),
  endLogin: vi.fn(async () => {}),
}));

const { POST } = await import("./route");

const call = (action: string, username: string, password = "correct horse battery", ip = "1.1.1.1") =>
  POST(
    new Request("http://localhost/api/account", {
      method: "POST",
      headers: { "content-type": "application/json", "x-clueless-account": "1", "cf-connecting-ip": ip },
      body: JSON.stringify({ action, username, password }),
    }),
  );

beforeEach(() => {
  limits.clear();
  authenticate.mockReset();
});

describe("POST /api/account rate limits", () => {
  it("locks one username after 10 failed sign-ins, but not other usernames", async () => {
    authenticate.mockResolvedValue(null);
    for (let i = 0; i < 10; i++) expect((await call("login", "victim")).status).toBe(401);
    expect((await call("login", "victim")).status).toBe(429);
    expect((await call("login", "someone_else")).status).toBe(401);
  });

  it("doesn't count successful sign-ins", async () => {
    authenticate.mockResolvedValue("a".repeat(64));
    for (let i = 0; i < 60; i++) expect((await call("login", "regular")).status).toBe(200);
  });

  it("limits failures per device/network across usernames", async () => {
    authenticate.mockResolvedValue(null);
    for (let i = 0; i < 50; i++) await call("login", `user_${i}`);
    expect((await call("login", "user_new")).status).toBe(429);
  });

  it("has no global lockout: another network can still sign in", async () => {
    authenticate.mockResolvedValue(null);
    for (let i = 0; i < 50; i++) await call("login", `user_${i}`, "wrong password!!", "6.6.6.6");
    expect((await call("login", "user_x", "wrong password!!", "6.6.6.6")).status).toBe(429);
    authenticate.mockResolvedValue("b".repeat(64));
    expect((await call("login", "student", "correct horse battery", "2.2.2.2")).status).toBe(200);
  });

  it("caps new accounts per network, and a taken username doesn't use a slot", async () => {
    authenticate.mockResolvedValue(null);
    expect((await call("register", "taken_name")).status).toBe(409);
    authenticate.mockResolvedValue("c".repeat(64));
    for (let i = 0; i < 20; i++) expect((await call("register", `new_${i}`)).status).toBe(200);
    expect((await call("register", "one_more")).status).toBe(429);
  });
});

describe("POST /api/account failures", () => {
  it("logs the real cause and returns a generic 503", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    authenticate.mockRejectedValue(new Error('relation "learner_accounts" does not exist'));
    const res = await call("register", "new_person");
    expect(res.status).toBe(503);
    expect(JSON.stringify(await res.json())).not.toContain("learner_accounts");
    expect(spy.mock.calls.flat().join(" ")).toContain('relation "learner_accounts" does not exist');
    spy.mockRestore();
  });
});
