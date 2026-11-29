// "Continue with Auth0": linking an Auth0 user to a Clueless account, against a tiny in-memory
// stand-in for learner_accounts / learner_logins (only the SQL signInWithAuth0 runs).
import { beforeEach, describe, expect, it, vi } from "vitest";

interface Row {
  id: string;
  username: string;
  email: string | null;
  full_name: string | null;
  password_hash: string;
  auth0_sub: string | null;
}
const accounts: Row[] = [];
const logins: { account_id: string }[] = [];

const query = vi.fn(async (sql: string, p: unknown[] = []) => {
  if (sql.startsWith("SELECT id FROM learner_accounts WHERE auth0_sub")) {
    return { rows: accounts.filter((a) => a.auth0_sub === p[0]).map(({ id }) => ({ id })) };
  }
  if (sql.startsWith("UPDATE learner_accounts SET auth0_sub")) {
    const a = accounts.find((r) => r.email?.toLowerCase() === p[1] && r.auth0_sub === null);
    if (a) a.auth0_sub = p[0] as string;
    return { rows: a ? [{ id: a.id }] : [] };
  }
  if (sql.startsWith("SELECT 1 FROM learner_accounts WHERE lower(email)")) {
    return { rows: [], rowCount: accounts.filter((a) => a.email?.toLowerCase() === p[0]).length };
  }
  if (sql.startsWith("INSERT INTO learner_accounts")) {
    const [id, username, email, full_name, password_hash, auth0_sub] = p as string[];
    const clash = accounts.some(
      (a) => a.username === username || (email && a.email === email) || a.auth0_sub === auth0_sub,
    );
    if (clash) return { rows: [] };
    accounts.push({ id, username, email, full_name, password_hash, auth0_sub });
    return { rows: [{ id }] };
  }
  if (sql.startsWith("INSERT INTO learner_logins")) logins.push({ account_id: p[1] as string });
  return { rows: [], rowCount: 0 };
});

vi.mock("pg", () => ({
  Pool: class {
    query = query;
    connect = async () => ({ query, release: () => {} });
  },
}));

process.env.DATABASE_URL = "postgres://test";
const { signInWithAuth0, usernameFrom } = await import("./account");
const { auth0Configured, getAuth0 } = await import("./auth0");

const existing = (over: Partial<Row>): Row => ({
  id: "acct-existing",
  username: "sam",
  email: "sam@uni.ac.uk",
  full_name: "Sam Student",
  password_hash: "salt:hash",
  auth0_sub: null,
  ...over,
});

beforeEach(() => {
  accounts.length = 0;
  logins.length = 0;
});

describe("signInWithAuth0", () => {
  it("creates an account with no usable password, and signs it in", async () => {
    const { token, created } = await signInWithAuth0({
      sub: "google-oauth2|1",
      email: "Alex.Lee@uni.ac.uk",
      email_verified: true,
      name: "Alex Lee",
    });
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect(created).toBe(true);
    expect(accounts).toHaveLength(1);
    expect(accounts[0]).toMatchObject({
      username: "alexlee",
      email: "alex.lee@uni.ac.uk",
      full_name: "Alex Lee",
      auth0_sub: "google-oauth2|1",
    });
    expect(accounts[0].password_hash.startsWith("auth0-")).toBe(true);
    expect(logins).toEqual([{ account_id: accounts[0].id }]);
  });

  it("signs the same Auth0 user back into the same account", async () => {
    await signInWithAuth0({ sub: "google-oauth2|1", email: "alex@uni.ac.uk", email_verified: true });
    const again = await signInWithAuth0({ sub: "google-oauth2|1", email: "alex@uni.ac.uk", email_verified: true });
    expect(again.created).toBe(false);
    expect(accounts).toHaveLength(1);
    expect(logins).toHaveLength(2);
  });

  it("links an existing password account when Auth0 has verified the same email", async () => {
    accounts.push(existing({}));
    await signInWithAuth0({ sub: "google-oauth2|2", email: "SAM@uni.ac.uk", email_verified: true });
    expect(accounts).toHaveLength(1);
    expect(accounts[0].auth0_sub).toBe("google-oauth2|2");
    expect(logins).toEqual([{ account_id: "acct-existing" }]);
  });

  it("never links or stores an unverified email", async () => {
    accounts.push(existing({}));
    await signInWithAuth0({ sub: "auth0|3", email: "sam@uni.ac.uk", email_verified: false });
    expect(accounts[0].auth0_sub).toBeNull();
    expect(accounts).toHaveLength(2);
    expect(accounts[1].email).toBeNull();
    expect(logins).toEqual([{ account_id: accounts[1].id }]);
  });

  it("picks another username when it's taken", async () => {
    accounts.push(existing({ username: "alex", email: "other@uni.ac.uk" }));
    await signInWithAuth0({ sub: "google-oauth2|4", email: "alex@example.com", email_verified: true });
    expect(accounts[1].username).toMatch(/^alex-[a-f0-9]{4}$/);
  });
});

describe("usernameFrom", () => {
  it("makes a valid username from an email or name", () => {
    expect(usernameFrom({ sub: "x", email: "Jo.O'Neil+uni@x.com" })).toBe("jooneiluni");
    expect(usernameFrom({ sub: "x", name: "Ana Sá" })).toBe("anas");
    expect(usernameFrom({ sub: "x", email: "a@x.com" })).toBe("student");
    expect(usernameFrom({ sub: "x", email: `${"a".repeat(60)}@x.com` })).toHaveLength(24);
  });
});

describe("Auth0 configuration", () => {
  it("is off, and creates no client, until every AUTH0_* secret is set", () => {
    for (const k of ["AUTH0_DOMAIN", "AUTH0_CLIENT_ID", "AUTH0_CLIENT_SECRET", "AUTH0_SECRET"]) delete process.env[k];
    expect(auth0Configured()).toBe(false);
    expect(getAuth0()).toBeNull();
  });
});
