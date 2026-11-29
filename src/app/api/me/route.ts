// "Your data": download everything Clueless stores about you, or delete it for good. Deleting never
// falls back to the in-memory db, so a database failure is reported instead of being mistaken for
// success.

import { apiError } from "@/shared/api-error";
import { NextResponse } from "next/server";
import { accountFor, accountPool, COOKIE } from "@/lib/auth/account";
import { ownerFor } from "@/lib/auth/limits";
import { getChatStore } from "@/lib/chat/store";
import { getGuestDb } from "@/lib/db";
import { armStats, forgetUser } from "@/lib/ml/client";

const reason = (err: unknown) => (err instanceof Error ? err.message : String(err));
const noStore = { "Cache-Control": "private, no-store" };

/** GET /api/me → everything Clueless stores about you, as a JSON download. */
export async function GET(request: Request) {
  const owner = await ownerFor(request);
  if (!owner) return apiError("Open the app in a browser to export your data.", 400);
  try {
    const account = owner.signedIn ? await accountFor(request) : null;
    const store = getChatStore(owner.signedIn);
    const summaries = await store.listThreads(owner.id);
    const chats = (await Promise.all(summaries.map((t) => store.getThread(owner.id, t.id)))).filter(Boolean);
    const data = {
      exportedAt: new Date().toISOString(),
      account: account
        ? { username: account.username, fullName: account.fullName, email: account.email, phone: account.phone }
        : null,
      learnerId: owner.id,
      practice: await getGuestDb().exportUserData(owner.id),
      chats,
      // What the ML service has learned about how you like answers (empty when it isn't running).
      answerStyles: (await armStats(owner.id))?.stats ?? [],
    };
    return new NextResponse(JSON.stringify(data, null, 2), {
      headers: {
        ...noStore,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="clueless-my-data-${data.exportedAt.slice(0, 10)}.json"`,
      },
    });
  } catch (err) {
    console.error("[me] export failed:", reason(err));
    return apiError("Export is unavailable right now. Try again in a minute.", 503);
  }
}

/**
 * DELETE /api/me { confirm: "delete" } → permanently delete your practice, chats and, if signed
 * in, your account. Needs the x-clueless-account header so another site can't trigger it.
 */
export async function DELETE(request: Request) {
  if (request.headers.get("x-clueless-account") !== "1") {
    return apiError("Invalid request.", 400);
  }
  const body = (await request.json().catch(() => null)) as { confirm?: unknown } | null;
  if (body?.confirm !== "delete") {
    return apiError('Type "delete" to confirm.', 400);
  }
  const owner = await ownerFor(request);
  if (!owner) return apiError("Nothing to delete.", 400);
  try {
    const practice = await getGuestDb().deleteUserData(owner.id);
    const chats = await getChatStore(owner.signedIn).deleteAllThreads(owner.id);
    await forgetUser(owner.id); // the ML service's answer-style stats; a no-op when it isn't running
    let account = false;
    if (owner.signedIn) {
      const pool = accountPool();
      // Keep problem reports for the team, but no longer linked to the account.
      await pool.query("UPDATE contact_messages SET account_id = NULL WHERE account_id = $1", [owner.id]);
      // Logins go with the account (ON DELETE CASCADE).
      account = Boolean((await pool.query("DELETE FROM learner_accounts WHERE id = $1", [owner.id])).rowCount);
    }
    const response = NextResponse.json({ ok: true, deleted: { ...practice, chats, account } }, { headers: noStore });
    if (owner.signedIn) response.cookies.set(COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
    return response;
  } catch (err) {
    console.error("[me] delete failed:", reason(err));
    return apiError(
      "Couldn't finish deleting your data. Try again in a minute; anything already deleted stays deleted.",
      503,
    );
  }
}
