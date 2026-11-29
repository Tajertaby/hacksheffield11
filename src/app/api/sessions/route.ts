// Starts a teaching session. Signed-in students get a saved session; guests get one in memory only,
// so nothing they say is stored. If account storage is down, the student keeps going signed out:
// the demo must never stop.

import { apiError } from "@/shared/api-error";
import { NextResponse } from "next/server";
import { accountFor, accountPool, type Account } from "@/lib/auth/account";
import { getDb, getGuestDb } from "@/lib/db";
import { isValidId } from "@/lib/db/validate";

const reason = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** Creates a session for { userId, lectureId }. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { userId?: unknown; lectureId?: unknown } | null;
  if (!body?.userId || !body.lectureId) {
    return apiError("userId and lectureId are required", 400);
  }
  if (!isValidId(body.userId) || !isValidId(body.lectureId)) {
    return apiError("Invalid userId or lectureId", 400);
  }
  const db = getDb();
  if (!(await db.getStudyPack(body.lectureId))) {
    return apiError("Lecture not found", 404);
  }

  // Accounts are optional: if account storage is down, the student keeps teaching signed out
  // (the demo must never die). Only a session that claims to belong to an account needs it.
  let account: Account | null = null;
  let accountsUp = true;
  try {
    account = await accountFor(request);
  } catch (err) {
    accountsUp = false;
    console.error("[sessions] account lookup failed, continuing signed out:", reason(err));
  }

  if (account) {
    try {
      const sessionId = "acct-" + crypto.randomUUID();
      const result = await accountPool().query(
        "INSERT INTO sessions(session_id,user_id,lecture_id) VALUES($1,$2,$3) RETURNING created_at",
        [sessionId, account.id, body.lectureId],
      );
      return NextResponse.json({
        sessionId,
        userId: account.id,
        lectureId: body.lectureId,
        createdAt: result.rows[0].created_at,
      });
    } catch (err) {
      // e.g. the lecture only exists in the in-memory fallback, or Postgres went away mid-request.
      console.error("[sessions] couldn't save an account session, continuing signed out:", reason(err));
    }
  } else if (body.userId.startsWith("acct-")) {
    return accountsUp ? apiError("Sign in required", 401) : apiError("Account storage is unavailable", 503);
  }

  const anonymousId = body.userId.startsWith("acct-") ? crypto.randomUUID() : body.userId;
  // No account: the session lives in memory only and is never saved.
  return NextResponse.json(await getGuestDb().createSession(anonymousId, body.lectureId));
}
