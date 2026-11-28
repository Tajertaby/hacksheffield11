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
const renameAccount = vi.fn();
const accountFor = vi.fn<(...a: unknown[]) => Promise<unknown>>(async () => null);

vi.mock("@/lib/auth/account", () => ({
  COOKIE: "clueless_login",
  SESSION_SECONDS: 60,
  accountPool: () => pool,
  accountFor: (...a: unknown[]) => accountFor(...a),
  authenticate: (...a: unknown[]) => authenticate(...a),
  endLogin: vi.fn(async () => {}),
  renameAccount: (...a: unknown[]) => renameAccount(...a),
}));

const { GET, POST } = await import("./route");

const post = (body: Record<string, unknown>, ip = "1.1.1.1") =>
  POST(
    new Request("http://localhost/api/account", {
      method: "POST",
      headers: { "content-type": "application/json", "x-clueless-account": "1", "cf-connecting-ip": ip },
      body: JSON.stringify(body),
    }),
  );
const call = (action: string, username: string, password = "correct horse battery", ip = "1.1.1.1") =>
  post(
    action === "register"
      ? {
          action,
          username,
          password,
          email: `${username}@example.ac.uk`,
          fullName: "Sam Student",
          phone: "+447700900123",
        }
      : { action, username, password },
    ip,
  );

beforeEach(() => {
  limits.clear();
  authenticate.mockReset();
  renameAccount.mockReset();
  accountFor.mockReset();
  accountFor.mockResolvedValue(null);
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

describe("POST /api/account sign-up details", () => {
  const register = (extra: Record<string, unknown>) =>
    post({ action: "register", username: "new_student", password: "correct horse battery", ...extra });

  it("requires a full name and a valid email", async () => {
    authenticate.mockResolvedValue("d".repeat(64));
    const ok = { fullName: "Sam Student", email: "sam@uni.ac.uk", phone: "+447700900123" };
    expect((await register({ ...ok, fullName: undefined })).status).toBe(400);
    expect((await register({ ...ok, email: undefined })).status).toBe(400);
    expect((await register({ ...ok, email: "not-an-email" })).status).toBe(400);
    expect((await register({ ...ok, fullName: "<script>" })).status).toBe(400);
    expect((await register({ ...ok, phone: undefined })).status).toBe(400);
    expect((await register({ ...ok, phone: "07700900123" })).status).toBe(400); // no country code
    expect((await register({ ...ok, phone: "+44 77" })).status).toBe(400); // too short
    expect(authenticate).not.toHaveBeenCalled();
  });

  it("passes a normalised profile to account creation", async () => {
    authenticate.mockResolvedValue("e".repeat(64));
    const res = await register({
      fullName: "  Zoë   O’Brien-Smith ",
      email: " Zoe@Uni.AC.uk ",
      phone: "+357 99 123-456",
    });
    expect(res.status).toBe(200);
    expect(authenticate).toHaveBeenCalledWith("new_student", "correct horse battery", {
      username: "new_student",
      email: "zoe@uni.ac.uk",
      fullName: "Zoë O’Brien-Smith",
      phone: "+35799123456",
    });
  });

  it("says when the username or email is taken", async () => {
    authenticate.mockResolvedValue(null);
    const res = await register({ fullName: "Sam Student", email: "sam@uni.ac.uk", phone: "+447700900123" });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/username or email/);
  });

  it("lets people sign in with their email instead of their username", async () => {
    authenticate.mockResolvedValue("f".repeat(64));
    const res = await post({ action: "login", username: "Sam@Uni.ac.uk", password: "correct horse battery" });
    expect(res.status).toBe(200);
    expect(authenticate).toHaveBeenCalledWith("sam@uni.ac.uk", "correct horse battery", undefined);
  });
});

describe("GET /api/account", () => {
  it("returns the signed-in profile for the header and account page", async () => {
    accountFor.mockResolvedValueOnce({
      id: "acct-1",
      username: "sam",
      fullName: "Sam Student",
      email: "sam@uni.ac.uk",
      phone: "+447700900123",
    });
    const res = await GET(new Request("http://localhost/api/account"));
    expect(await res.json()).toEqual({
      account: { username: "sam", fullName: "Sam Student", email: "sam@uni.ac.uk", phone: "+447700900123" },
      history: [],
    });
  });
});

describe("POST /api/account rename", () => {
  const rename = (username: unknown) => post({ action: "rename", username });
  const signedIn = () =>
    accountFor.mockResolvedValue({ id: "acct-1", username: "sam", fullName: null, email: null, phone: null });

  it("changes to a free username", async () => {
    signedIn();
    renameAccount.mockResolvedValue("ok");
    const res = await rename(" New_Name ");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, username: "new_name" });
    expect(renameAccount).toHaveBeenCalledWith("acct-1", "new_name");
  });

  it("says when the username is taken", async () => {
    signedIn();
    renameAccount.mockResolvedValue("taken");
    const res = await rename("someone");
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/taken/);
  });

  it("rejects invalid usernames and requires sign-in", async () => {
    signedIn();
    expect((await rename("a")).status).toBe(400);
    expect((await rename("has space")).status).toBe(400);
    accountFor.mockResolvedValue(null);
    expect((await rename("fine_name")).status).toBe(401);
    expect(renameAccount).not.toHaveBeenCalled();
  });
});
