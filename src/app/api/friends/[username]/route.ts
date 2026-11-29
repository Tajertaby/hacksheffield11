// GET /api/friends/[username] → that learner's profile, for their accepted friends (or themselves).
// Everyone else gets 403, so a username alone never reveals what someone studies.

import { accountFor } from "@/lib/auth/account";
import { friendProfile } from "@/lib/friends/profile";
import { apiError } from "@/shared/api-error";

/** The friend's profile: points, streak, friend count and what they're practising. */
export async function GET(req: Request, ctx: RouteContext<"/api/friends/[username]">) {
  const username = (await ctx.params).username.toLowerCase();
  if (!/^[a-z0-9_-]{3,32}$/.test(username)) return apiError("Invalid username.", 400);
  try {
    const me = await accountFor(req);
    if (!me) return apiError("Sign in to see your friends.", 401);
    const profile = await friendProfile(me.id, username);
    if (profile === "missing") return apiError("No learner has that username.", 404);
    if (profile === "private") return apiError("Only friends can see this profile.", 403);
    return Response.json(profile, { headers: { "cache-control": "private, no-store" } });
  } catch {
    return apiError("Profiles are temporarily unavailable.", 503);
  }
}
