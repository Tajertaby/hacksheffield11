import { NextResponse } from "next/server";
import { accountFor, accountPool, type Account } from "@/lib/auth/account";
import { getDb, getGuestDb } from "@/lib/db";
import { isValidId } from "@/lib/db/validate";

const reason = (err: unknown) => (err instanceof Error ? err.message : String(err));

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { userId?: unknown; lectureId?: unknown } | null;
  if (!body?.userId || !body.lectureId) {
    return NextResponse.json({ error: "userId and lectureId are required" }, { status: 400 });
  }
  if (!isValidId(body.userId) || !isValidId(body.lectureId)) {
    return NextResponse.json({ error: "Invalid userId or lectureId" }, { status: 400 });
  }
  const db = getDb();
  if (!(await db.getStudyPack(body.lectureId))) {
    return NextResponse.json({ error: "Lecture not found" }, { status: 404 });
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
    return accountsUp
      ? NextResponse.json({ error: "Sign in required" }, { status: 401 })
      : NextResponse.json({ error: "Account storage is unavailable" }, { status: 503 });
  }

  const anonymousId = body.userId.startsWith("acct-") ? crypto.randomUUID() : body.userId;
  // No account: the session lives in memory only and is never saved.
  return NextResponse.json(await getGuestDb().createSession(anonymousId, body.lectureId));
}
