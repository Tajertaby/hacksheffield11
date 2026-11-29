// Saves the onboarding profile (name, interests, explanation style) that shapes hints and "Explain
// it my way". Signed-in only, so profiles are never attached to a guest.

import { apiError } from "@/shared/api-error";
import { accountFor, accountPool } from "@/lib/auth/account";
import { profileSchema, loadProfile } from "@/lib/teaching/profile";
const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "private, no-store" } });
/** The signed-in user's profile. */
export async function GET(req: Request) {
  try {
    const account = await accountFor(req);
    if (!account)
      return reply({ error: { code: "unauthenticated", message: "Sign in to save your preferences." } }, 401);
    return reply({ profile: await loadProfile(account.id), name: account.fullName ?? account.username });
  } catch {
    return apiError("The service is temporarily unavailable.", 503);
  }
}
/** Saves the profile after validating it. */
export async function POST(req: Request) {
  try {
    if (req.headers.get("x-clueless-account") !== "1")
      return reply({ error: { code: "invalid_request", message: "Invalid request." } }, 400);
    const account = await accountFor(req);
    if (!account)
      return reply({ error: { code: "unauthenticated", message: "Sign in to save your preferences." } }, 401);
    const parsed = profileSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success)
      return reply(
        { error: { code: "invalid_profile", message: "Enter a name and choose an interest and style." } },
        400,
      );
    await accountPool().query(
      "INSERT INTO learner_preferences(account_id,profile) VALUES($1,$2) ON CONFLICT(account_id) DO UPDATE SET profile=excluded.profile",
      [account.id, parsed.data],
    );
    return reply({ profile: parsed.data });
  } catch {
    return apiError("The service is temporarily unavailable.", 503);
  }
}
