import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { Pool } from "pg";
import { NextRequest } from "next/server";
import { PostgresDb } from "@/lib/db/postgres";

export const COOKIE = "clueless_login";
export const SESSION_SECONDS = 60 * 60 * 24 * 14;
const derive = promisify(scrypt);
const digest = (token: string) => createHash("sha256").update(token).digest("hex");
let pool: Pool | undefined;
export function accountPool() {
  if (!process.env.DATABASE_URL) throw new Error("Accounts require PostgreSQL");
  return (pool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 4, connectionTimeoutMillis: 3000 }));
}

export interface Account {
  id: string;
  username: string;
  fullName: string | null;
  email: string | null;
  phone: string | null;
}

/** What a new account provides at sign-up (already validated and normalised by the route). */
export interface NewProfile {
  username: string;
  email: string;
  fullName: string;
  /** International (E.164) format, e.g. +447700900123. */
  phone: string;
}
function tokenFrom(request: Request) {
  const token = new NextRequest(request.url, { headers: request.headers }).cookies.get(COOKIE)?.value;
  return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
}
export async function accountFor(request: Request): Promise<Account | null> {
  const token = tokenFrom(request);
  if (!token) return null;
  const result = await accountPool().query<Account>(
    'SELECT a.id,a.username,a.full_name AS "fullName",a.email,a.phone FROM learner_accounts a JOIN learner_logins l ON l.account_id=a.id WHERE l.token_hash=$1 AND l.expires_at>now()',
    [digest(token)],
  );
  return result.rows[0] ?? null;
}

/**
 * Signs in (`login` is a username or email) or, with `profile`, creates the account and signs in.
 * Returns a login token, or null for a wrong password or a username/email that's already taken.
 */
export async function authenticate(login: string, password: string, profile?: NewProfile) {
  const db = accountPool();
  const register = !!profile;
  const existing = register
    ? undefined
    : (
        await db.query<{ id: string; password_hash: string }>(
          "SELECT id,password_hash FROM learner_accounts WHERE username=$1 OR lower(email)=$1 LIMIT 1",
          [login],
        )
      ).rows[0];
  const [salt, expected] = existing?.password_hash.split(":") ?? [randomBytes(16).toString("hex"), ""];
  const hash = (await derive(password, salt, 64)) as Buffer;
  if (!register && (!existing || !timingSafeEqual(hash, Buffer.from(expected, "hex")))) return null;
  const token = randomBytes(32).toString("hex");
  const id = existing?.id ?? "acct-" + randomUUID();
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    if (register) {
      // No conflict target: a taken username or a taken email both leave the insert empty.
      const inserted = await client.query(
        "INSERT INTO learner_accounts(id,username,email,full_name,phone,password_hash) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING",
        [id, profile.username, profile.email, profile.fullName, profile.phone, salt + ":" + hash.toString("hex")],
      );
      if (!inserted.rowCount) {
        await client.query("ROLLBACK");
        return null;
      }
    }
    await client.query("DELETE FROM learner_logins WHERE account_id=$1 AND expires_at<=now()", [id]);
    await client.query(
      "INSERT INTO learner_logins(token_hash,account_id,expires_at) VALUES($1,$2,now()+$3*interval '1 second')",
      [digest(token), id, SESSION_SECONDS],
    );
    await client.query("COMMIT");
    return token;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Changes an account's password after checking the current one, then signs out every other
 * device (their logins are deleted; the request's own login stays valid).
 */
export async function changePassword(
  request: Request,
  accountId: string,
  current: string,
  next: string,
): Promise<"changed" | "wrong_password"> {
  const db = accountPool();
  const row = (
    await db.query<{ password_hash: string }>("SELECT password_hash FROM learner_accounts WHERE id=$1", [accountId])
  ).rows[0];
  const [salt, expected] = row?.password_hash.split(":") ?? [randomBytes(16).toString("hex"), ""];
  const hash = (await derive(current, salt, 64)) as Buffer;
  const stored = Buffer.from(expected, "hex");
  if (!row || stored.length !== hash.length || !timingSafeEqual(hash, stored)) return "wrong_password";

  const newSalt = randomBytes(16).toString("hex");
  const newHash = (await derive(next, newSalt, 64)) as Buffer;
  const token = tokenFrom(request);
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    await client.query("UPDATE learner_accounts SET password_hash=$1 WHERE id=$2", [
      newSalt + ":" + newHash.toString("hex"),
      accountId,
    ]);
    await client.query("DELETE FROM learner_logins WHERE account_id=$1 AND token_hash<>$2", [
      accountId,
      token ? digest(token) : "",
    ]);
    await client.query("COMMIT");
    return "changed";
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function endLogin(request: Request) {
  const token = tokenFrom(request);
  if (token) await accountPool().query("DELETE FROM learner_logins WHERE token_hash=$1", [digest(token)]);
}

export async function privateSession(request: Request, sessionId: string) {
  const account = await accountFor(request);
  if (!account) return null;
  const db = new PostgresDb(accountPool());
  const session = await db.getSession(sessionId);
  return session?.userId === account.id ? { session, db } : null;
}
