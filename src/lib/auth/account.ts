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
}
function tokenFrom(request: Request) {
  const token = new NextRequest(request.url, { headers: request.headers }).cookies.get(COOKIE)?.value;
  return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
}
export async function accountFor(request: Request): Promise<Account | null> {
  const token = tokenFrom(request);
  if (!token) return null;
  const result = await accountPool().query<Account>(
    "SELECT a.id,a.username FROM learner_accounts a JOIN learner_logins l ON l.account_id=a.id WHERE l.token_hash=$1 AND l.expires_at>now()",
    [digest(token)],
  );
  return result.rows[0] ?? null;
}

export async function authenticate(username: string, password: string, register: boolean) {
  const db = accountPool();
  const existing = register
    ? undefined
    : (
        await db.query<Account & { password_hash: string }>(
          "SELECT id,username,password_hash FROM learner_accounts WHERE username=$1",
          [username],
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
      const inserted = await client.query(
        "INSERT INTO learner_accounts(id,username,password_hash) VALUES($1,$2,$3) ON CONFLICT(username) DO NOTHING",
        [id, username, salt + ":" + hash.toString("hex")],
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
