// Accounts are optional: sign up, sign in, sign out, change username or password. Passwords never
// leave the server and login cookies are httpOnly. Every write needs the x-clueless-account header
// so another site can't post a form here, and failures are rate-limited per username and per
// device.

/** Serve signed-in account details and account management actions. */
import { hasTaAccess } from "@/lib/teaching/reviews";
import { isValidId } from "@/lib/db/validate";
import { apiError } from "@/shared/api-error";
import { NextResponse } from "next/server";
import {
  accountFor,
  accountPool,
  authenticate,
  changePassword,
  COOKIE,
  endLogin,
  renameAccount,
  SESSION_SECONDS,
  type NewProfile,
} from "@/lib/auth/account";
import { clientKey, refund, takeAttempt } from "@/lib/auth/limits";
import { auth0Configured } from "@/lib/auth/auth0";

const USERNAME = /^[a-z0-9_-]{3,32}$/;
// Deliberately simple: one @, a dot in the domain, no spaces. Real checking would need a confirmation email.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Letters (any language), spaces, apostrophes, hyphens and dots; no control characters or markup.
// E.164: a + then country code and number, 8–15 digits in all, no leading zero.
const PHONE = /^\+[1-9]\d{7,14}$/;
const FULL_NAME = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]{0,79}$/u;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

/** Log the real cause of an account-storage failure (the response stays generic). */
function logFailure(where: string, err: unknown) {
  console.error(`[account] ${where} failed:`, err instanceof Error ? err.message : String(err));
}

/** Return the current account and its practice history. */
/**
 * Who is signed in, plus their recent practice. A signed-out visitor gets { account: null }, not an
 * error.
 */
export async function GET(request: Request) {
  try {
    const account = await accountFor(request);
    // auth0: whether to offer "Continue with Auth0" on the sign-in page.
    if (!account) return json({ account: null, auth0: auth0Configured() });
    const history = await accountPool().query<{ id: string; title: string; date: string }>(
      "SELECT s.session_id AS id,p.title,s.created_at AS date FROM sessions s JOIN study_packs p ON p.lecture_id=s.lecture_id WHERE s.user_id=$1 ORDER BY s.created_at DESC LIMIT 50",
      [account.id],
    );
    const { username, fullName, email, phone, hasPassword } = account;
    return json({
      account: { username, fullName, email, phone, hasPassword },
      history: history.rows,
      ...(hasTaAccess(account.id) ? { teachingAssistant: true } : {}),
    });
  } catch (err) {
    logFailure("GET /api/account", err);
    return apiError("Accounts are temporarily unavailable.", 503);
  }
}

/**
 * DELETE /api/account?sessionId= → remove one practice from your "Recent practice": the session and
 * its teach events go (traces and TA reviews follow by cascade), so its points leave the leaderboard
 * too. Only your own sessions can be removed, and it needs the x-clueless-account header so another
 * site can't trigger it. The lecture itself is shared content and stays.
 */
export async function DELETE(request: Request) {
  const sessionId = new URL(request.url).searchParams.get("sessionId");
  if (request.headers.get("x-clueless-account") !== "1" || !sessionId || !isValidId(sessionId)) {
    return apiError("Invalid request.", 400);
  }
  try {
    const account = await accountFor(request);
    if (!account) return apiError("Sign in to manage your practice.", 401);
    const client = await accountPool().connect();
    try {
      await client.query("BEGIN");
      // Delete the session first, scoped to this account: if it isn't theirs, nothing else is touched.
      const removed = await client.query("DELETE FROM sessions WHERE session_id = $1 AND user_id = $2", [
        sessionId,
        account.id,
      ]);
      if (!removed.rowCount) {
        await client.query("ROLLBACK");
        return apiError("That practice isn't in your history.", 404);
      }
      await client.query("DELETE FROM teach_events WHERE session_id = $1 AND user_id = $2", [sessionId, account.id]);
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
    return json({ ok: true });
  } catch (err) {
    logFailure("DELETE /api/account", err);
    return apiError("Couldn't remove it just now. Try again in a minute.", 503);
  }
}

// Rate limits, per 10-minute window. No global limit: one person hammering the endpoint must
// not lock every student out. Successful attempts are refunded, so only failures add up.
const LIMITS = {
  username: 10, // failed sign-ins per username (stops password guessing on one account)
  client: 50, // failed attempts per device/network (stops guessing across many usernames)
  registrations: 20, // new accounts per device/network (stops mass sign-ups)
  renames: 10, // username changes per account
};

/**
 * Signed-in only. A wrong current password counts against the same per-username limit as failed
 * sign-ins, so this can't be used to guess passwords faster. The login cookie is left as it is.
 */
async function changePasswordAction(request: Request, body: Record<string, unknown>) {
  const { currentPassword, newPassword } = body;
  if (typeof currentPassword !== "string" || !currentPassword || currentPassword.length > 128) {
    return apiError("Enter your current password.", 400);
  }
  if (typeof newPassword !== "string" || newPassword.length < 12 || newPassword.length > 128) {
    return apiError("Use a new password of 12 to 128 characters.", 400);
  }
  if (newPassword === currentPassword) {
    return apiError("Your new password must be different from your current one.", 400);
  }
  const account = await accountFor(request);
  if (!account) return apiError("Sign in to change your password.", 401);
  const user = "user:" + account.username;
  if (!(await takeAttempt(user, LIMITS.username))) {
    return apiError("Too many attempts. Try again in ten minutes.", 429);
  }
  if ((await changePassword(request, account.id, currentPassword, newPassword)) === "wrong_password") {
    return apiError("Your current password is incorrect.", 401);
  }
  await refund(user);
  return json({ ok: true });
}

/** Handle mutations for the authenticated account or a new sign-in. */
/**
 * All account actions in one endpoint, chosen by body.action (register, login, logout, rename,
 * change_password).
 */
export async function POST(request: Request) {
  if (
    request.headers.get("x-clueless-account") !== "1" ||
    !request.headers.get("content-type")?.startsWith("application/json")
  )
    return apiError("Invalid account request.", 400);
  const body = await request.json().catch(() => null);
  const action = body?.action;
  try {
    if (action === "change_password") return await changePasswordAction(request, body);
    if (action === "add_email") {
      const account = await accountFor(request);
      if (!account) return apiError("Sign in to add your email.", 401);
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      if (!EMAIL.test(email) || email.length > 254) return apiError("Enter a valid email address.", 400);
      if (account.email === email) return json({ email });
      try {
        const saved = await accountPool().query(
          "UPDATE learner_accounts SET email=$1 WHERE id=$2 AND NULLIF(email,'') IS NULL RETURNING email",
          [email, account.id],
        );
        if (!saved.rowCount) return apiError("Your account already has an email. Refresh to see it.", 409);
        return json({ email: saved.rows[0].email });
      } catch (err) {
        if ((err as { code?: string }).code === "23505") return apiError("That email is already in use.", 409);
        throw err;
      }
    }
    let token = "";
    if (action === "logout") await endLogin(request);
    else if (action === "rename") {
      const account = await accountFor(request);
      if (!account) return apiError("Sign in to change your username.", 401);
      const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
      if (!USERNAME.test(username)) {
        return apiError("Use a 3–32 character username (letters, numbers, _ or -).", 400);
      }
      if (username === account.username) return json({ ok: true, username });
      if (!(await takeAttempt("rename:" + account.id, LIMITS.renames))) {
        return apiError("Too many username changes. Try again in ten minutes.", 429);
      }
      if ((await renameAccount(account.id, username)) === "taken") {
        return apiError(`The username “${username}” is taken. Try another.`, 409);
      }
      // Renaming keeps you signed in: the login cookie is tied to the account, not the name.
      return json({ ok: true, username });
    } else {
      if (action !== "register" && action !== "login") return apiError("Unknown account action.", 400);
      const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
      const password = body.password;
      if (typeof password !== "string" || !password || password.length > 128) {
        return apiError("Enter a password of up to 128 characters.", 400);
      }
      let profile: NewProfile | undefined;
      if (action === "register") {
        const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
        const fullName = typeof body.fullName === "string" ? body.fullName.trim().replace(/\s+/g, " ") : "";
        if (!FULL_NAME.test(fullName)) return apiError("Enter your full name (up to 80 characters).", 400);
        if (!EMAIL.test(email) || email.length > 254) return apiError("Enter a valid email address.", 400);
        const phone = typeof body.phone === "string" ? body.phone.replace(/[\s().-]/g, "") : "";
        if (!PHONE.test(phone)) return apiError("Enter a valid phone number with its country code.", 400);
        if (!USERNAME.test(username)) {
          return apiError("Use a 3–32 character username (letters, numbers, _ or -).", 400);
        }
        if (password.length < 12) return apiError("Use a password of at least 12 characters.", 400);
        profile = { username, email, fullName, phone };
      } else if (!USERNAME.test(username) && !(EMAIL.test(username) && username.length <= 254)) {
        return apiError("Enter your username or email.", 400);
      }
      const tooMany = apiError("Too many attempts. Try again in ten minutes.", 429);
      const client = "client:" + clientKey(request);
      const user = "user:" + username;
      const signups = "register:" + clientKey(request);
      if (!(await takeAttempt(client, LIMITS.client))) return tooMany;
      if (action === "login" && !(await takeAttempt(user, LIMITS.username))) {
        await refund(client);
        return tooMany;
      }
      if (action === "register" && !(await takeAttempt(signups, LIMITS.registrations))) {
        await refund(client);
        return tooMany;
      }
      await accountPool().query("DELETE FROM learner_login_limits WHERE resets_at < now()");
      const issued = await authenticate(username, password, profile);
      if (!issued) {
        // Failures keep their attempts. A taken username doesn't use up a sign-up slot.
        if (action === "register") await refund(signups);
        return action === "register"
          ? apiError("That username or email is already in use.", 409)
          : apiError("Incorrect username, email or password.", 401);
      }
      await refund(client);
      if (action === "login") await refund(user);
      token = issued;
    }
    const response = json({ ok: true });
    const host = new URL(request.url).hostname;
    response.cookies.set(COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure:
        request.headers.get("x-forwarded-proto") === "https" ||
        new URL(request.url).protocol === "https:" ||
        (!["localhost", "127.0.0.1", "[::1]"].includes(host) && process.env.NODE_ENV === "production"),
      maxAge: token ? SESSION_SECONDS : 0,
    });
    return response;
  } catch (err) {
    logFailure(`POST /api/account (${typeof action === "string" ? action : "unknown"})`, err);
    return apiError("Accounts are temporarily unavailable. Check the database connection and migrations.", 503);
  }
}
