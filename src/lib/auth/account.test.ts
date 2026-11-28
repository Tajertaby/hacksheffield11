// changePassword against a fake pg pool: the hash really is checked and replaced.
import { randomBytes, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { beforeEach, describe, expect, it, vi } from "vitest";

const derive = promisify(scrypt);
const store = { hash: "" };
const calls: { sql: string; params: unknown[] }[] = [];

const query = vi.fn(async (sql: string, params: unknown[] = []) => {
  calls.push({ sql, params });
  if (sql.startsWith("SELECT password_hash")) return { rows: store.hash ? [{ password_hash: store.hash }] : [] };
  if (sql.startsWith("UPDATE learner_accounts")) store.hash = params[0] as string;
  return { rows: [], rowCount: 1 };
});

vi.mock("pg", () => ({
  Pool: class {
    query = query;
    connect = async () => ({ query, release: () => {} });
  },
}));

process.env.DATABASE_URL = "postgres://test";
const { changePassword } = await import("./account");

async function hashOf(password: string) {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + ((await derive(password, salt, 64)) as Buffer).toString("hex");
}
async function matches(password: string, stored: string) {
  const [salt, hex] = stored.split(":");
  return ((await derive(password, salt, 64)) as Buffer).toString("hex") === hex;
}

const token = "a".repeat(64);
const request = () => new Request("http://localhost/api/account", { headers: { cookie: `clueless_login=${token}` } });

beforeEach(async () => {
  store.hash = await hashOf("old password 123");
  calls.length = 0;
});

describe("changePassword", () => {
  it("replaces the hash with one for the new password", async () => {
    expect(await changePassword(request(), "acct-1", "old password 123", "new password 456")).toBe("changed");
    expect(await matches("new password 456", store.hash)).toBe(true);
    expect(await matches("old password 123", store.hash)).toBe(false);
  });

  it("signs out other devices but not this one", async () => {
    await changePassword(request(), "acct-1", "old password 123", "new password 456");
    const del = calls.find((c) => c.sql.startsWith("DELETE FROM learner_logins"));
    expect(del?.sql).toContain("token_hash<>$2");
    expect(del?.params[0]).toBe("acct-1");
    expect(del?.params[1]).toMatch(/^[a-f0-9]{64}$/);
    expect(del?.params[1]).not.toBe(token); // compared as a digest, like every stored token
  });

  it("leaves everything alone when the current password is wrong", async () => {
    const before = store.hash;
    expect(await changePassword(request(), "acct-1", "not my password", "new password 456")).toBe("wrong_password");
    expect(store.hash).toBe(before);
    expect(calls.some((c) => c.sql.startsWith("UPDATE") || c.sql.startsWith("DELETE"))).toBe(false);
  });

  it("treats an unknown account like a wrong password", async () => {
    store.hash = "";
    expect(await changePassword(request(), "acct-404", "old password 123", "new password 456")).toBe("wrong_password");
  });
});
