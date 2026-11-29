// Shared helpers for rate limits and for working out whose data a request is about (an account, or
// a browser's anonymous id).

import { accountFor, accountPool } from "@/lib/auth/account";
import { isValidId } from "@/lib/db/validate";

/**
 * Rate-limit buckets in Postgres (learner_login_limits), 10-minute windows.
 * Atomically takes one attempt from a bucket; false if it's already at its limit.
 */
export async function takeAttempt(bucket: string, limit: number) {
  const result = await accountPool().query(
    `INSERT INTO learner_login_limits AS l(bucket,attempts,resets_at) VALUES($1,1,now()+interval '10 minutes')
     ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN l.resets_at<=now() THEN 1 ELSE l.attempts+1 END,
     resets_at=CASE WHEN l.resets_at<=now() THEN excluded.resets_at ELSE l.resets_at END
     WHERE l.resets_at<=now() OR l.attempts<$2 RETURNING attempts`,
    [bucket, limit],
  );
  return Boolean(result.rowCount);
}

/** Give an attempt back (it succeeded, or a later check rejected the request first). */
export async function refund(bucket: string) {
  await accountPool().query("UPDATE learner_login_limits SET attempts=GREATEST(attempts-1,0) WHERE bucket=$1", [
    bucket,
  ]);
}

/**
 * Who is asking, for rate limiting. Behind a proxy (Cloudflare tunnel, Vercel) the first hop is
 * trustworthy; without one these headers can be spoofed, so per-account limits still apply.
 */
export function clientKey(request: Request) {
  const h = request.headers;
  const ip =
    h.get("cf-connecting-ip") ?? h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  return ip.slice(0, 64);
}

/**
 * Whose data this is: the signed-in account, or else this browser's anonymous id, sent in the
 * `x-clueless-user` header (the same id the teach page uses). Null when neither is usable.
 */
export async function ownerFor(request: Request): Promise<{ id: string; signedIn: boolean } | null> {
  const account = await accountFor(request).catch(() => null);
  if (account) return { id: account.id, signedIn: true };
  const anon = request.headers.get("x-clueless-user");
  if (anon && isValidId(anon) && !anon.startsWith("acct-")) return { id: anon, signedIn: false };
  return null;
}
