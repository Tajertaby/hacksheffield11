// Optional accounts. Passwords are hashed with scrypt and login tokens are stored hashed, so a
// database leak doesn't expose either. Account sessions are private to their owner.

import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { Pool, type PoolClient } from "pg";
import { NextRequest } from "next/server";
import { PostgresDb } from "@/lib/db/postgres";

/** Name of the login cookie (httpOnly, so page scripts can't read it). */
export const COOKIE = "clueless_login";
/** How long a login lasts before signing in again. */
export const SESSION_SECONDS = 60 * 60 * 24 * 14;
const derive = promisify(scrypt);
const digest = (token: string) => createHash("sha256").update(token).digest("hex");
let pool: Pool | undefined;
/**
 * The Postgres pool for account data. Throws without DATABASE_URL, because accounts can't live in
 * memory.
 */
export function accountPool() {
  if (!process.env.DATABASE_URL) throw new Error("Accounts require PostgreSQL");
  return (pool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 4, connectionTimeoutMillis: 3000 }));
}

/** The signed-in learner, as the app sees them. */
export interface Account {
  id: string;
  username: string;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  /** False for accounts created through Auth0, which have no password to change. */
  hasPassword: boolean;
}

/** Accounts created through Auth0 get an unusable password: a random secret under this salt prefix. */
const AUTH0_SALT_PREFIX = "auth0-";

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
/** Who sent this request, from the login cookie; null when signed out or the login expired. */
export async function accountFor(request: Request): Promise<Account | null> {
  const token = tokenFrom(request);
  if (!token) return null;
  const result = await accountPool().query<Account>(
    `SELECT a.id,a.username,a.full_name AS "fullName",a.email,a.phone,
     a.password_hash NOT LIKE $2 AS "hasPassword"
     FROM learner_accounts a JOIN learner_logins l ON l.account_id=a.id WHERE l.token_hash=$1 AND l.expires_at>now()`,
    [digest(token), AUTH0_SALT_PREFIX + "%"],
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
    await startLogin(client, id, token);
    await client.query("COMMIT");
    return token;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

/** Records a new login for the account (and clears its expired ones). Run inside a transaction. */
async function startLogin(client: PoolClient, accountId: string, token: string) {
  await client.query("DELETE FROM learner_logins WHERE account_id=$1 AND expires_at<=now()", [accountId]);
  await client.query(
    "INSERT INTO learner_logins(token_hash,account_id,expires_at) VALUES($1,$2,now()+$3*interval '1 second')",
    [digest(token), accountId, SESSION_SECONDS],
  );
}

/** What Auth0 tells us about the person who just signed in (from the ID token). */
export interface Auth0User {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
}

/** A valid, unique-looking username from an email or name, e.g. "sam.student@uni.ac.uk" → "samstudent". */
export function usernameFrom(user: Auth0User) {
  const base = (user.email?.split("@")[0] ?? user.name ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 24);
  return base.length >= 3 ? base : "student";
}

/**
 * Signs in someone Auth0 has authenticated, and returns a Clueless login token. Finds their account
 * by Auth0 id; else links an existing account with the same email if Auth0 verified that email;
 * else creates an account (username from their email, no usable password). `created` says a new
 * account was made, so someone who deleted theirs isn't misled into thinking it came back.
 */
export async function signInWithAuth0(user: Auth0User): Promise<{ token: string; created: boolean }> {
  const client = await accountPool().connect();
  const token = randomBytes(32).toString("hex");
  try {
    await client.query("BEGIN");
    const email = user.email?.trim().toLowerCase() || null;
    let id = (await client.query<{ id: string }>("SELECT id FROM learner_accounts WHERE auth0_sub=$1", [user.sub]))
      .rows[0]?.id;
    if (!id && email && user.email_verified) {
      id = (
        await client.query<{ id: string }>(
          "UPDATE learner_accounts SET auth0_sub=$1 WHERE lower(email)=$2 AND auth0_sub IS NULL RETURNING id",
          [user.sub, email],
        )
      ).rows[0]?.id;
    }
    const created = !id;
    if (!id) {
      const salt = AUTH0_SALT_PREFIX + randomBytes(16).toString("hex");
      const hash = ((await derive(randomBytes(32).toString("hex"), salt, 64)) as Buffer).toString("hex");
      const base = usernameFrom(user);
      // An unverified or already-used email isn't stored, so it can't take over someone's address.
      const emailFree =
        email &&
        user.email_verified &&
        !(await client.query("SELECT 1 FROM learner_accounts WHERE lower(email)=$1", [email])).rowCount;
      const storedEmail = emailFree ? email : null;
      for (let attempt = 0; attempt < 5 && !id; attempt++) {
        const username = attempt ? `${base.slice(0, 27)}-${randomBytes(2).toString("hex")}` : base;
        id = (
          await client.query<{ id: string }>(
            `INSERT INTO learner_accounts(id,username,email,full_name,password_hash,auth0_sub) VALUES($1,$2,$3,$4,$5,$6)
             ON CONFLICT DO NOTHING RETURNING id`,
            [
              "acct-" + randomUUID(),
              username,
              storedEmail,
              user.name?.slice(0, 80) ?? null,
              salt + ":" + hash,
              user.sub,
            ],
          )
        ).rows[0]?.id;
      }
      if (!id) throw new Error("Couldn't create an account for this Auth0 user");
    }
    await startLogin(client, id, token);
    await client.query("COMMIT");
    return { token, created };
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

/** Signs out by deleting the login on the server, so a copied cookie stops working too. */
export async function endLogin(request: Request) {
  const token = tokenFrom(request);
  if (token) await accountPool().query("DELETE FROM learner_logins WHERE token_hash=$1", [digest(token)]);
}

/** Returns an account session only if the signed-in user owns it; otherwise null. */
export async function privateSession(request: Request, sessionId: string) {
  const account = await accountFor(request);
  if (!account) return null;
  const db = new PostgresDb(accountPool());
  const session = await db.getSession(sessionId);
  return session?.userId === account.id ? { session, db } : null;
}

/** Change an account's username. "taken" when another account already has it (case-insensitive by storage). */
export async function renameAccount(accountId: string, username: string): Promise<"ok" | "taken"> {
  try {
    await accountPool().query("UPDATE learner_accounts SET username=$1 WHERE id=$2", [username, accountId]);
    return "ok";
  } catch (err) {
    if ((err as { code?: string }).code === "23505") return "taken"; // unique_violation
    throw err;
  }
}
