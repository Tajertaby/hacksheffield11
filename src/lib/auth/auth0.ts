// Optional "Continue with Auth0" sign-in. Auth0 handles the login page (Google and any other
// connections enabled on the tenant); on the way back, onCallback links the person to a Clueless
// account and sets the normal Clueless login cookie, so the rest of the app is unchanged.
// Without the AUTH0_* env vars the button is hidden and /auth/* does nothing.
import { Auth0Client } from "@auth0/nextjs-auth0/server";
import { NextResponse } from "next/server";
import { COOKIE, SESSION_SECONDS, signInWithAuth0 } from "./account";

/** True when all the AUTH0_* settings are present; otherwise the Auth0 button stays hidden. */
export const auth0Configured = () =>
  Boolean(
    process.env.AUTH0_DOMAIN &&
    process.env.AUTH0_CLIENT_ID &&
    process.env.AUTH0_CLIENT_SECRET &&
    process.env.AUTH0_SECRET,
  );

/**
 * Where people land after Auth0: the account page, with ?auth0=created for a brand-new account or
 * ?auth0=failed|unavailable when something went wrong.
 */
const ACCOUNT_PAGE = "/sign-in";

const g = globalThis as unknown as { __cluelessAuth0?: Auth0Client };

/** The Auth0 client, created once, or null when Auth0 isn't configured. */
export function getAuth0(): Auth0Client | null {
  if (!auth0Configured()) return null;
  g.__cluelessAuth0 ??= new Auth0Client({
    signInReturnToPath: ACCOUNT_PAGE,
    // Only who they are: no refresh tokens, since the app keeps its own login.
    authorizationParameters: { scope: "openid profile email" },
    async onCallback(error, ctx, session) {
      const base = ctx.appBaseUrl ?? process.env.APP_BASE_URL ?? "http://localhost:3000";
      const to = (problem?: string) =>
        NextResponse.redirect(new URL(problem ? `${ACCOUNT_PAGE}?auth0=${problem}` : ACCOUNT_PAGE, base));
      if (error || !session?.user?.sub) {
        console.warn("[auth0] sign-in failed:", error?.message ?? "no user in session");
        return to("failed");
      }
      try {
        const { token, created } = await signInWithAuth0({
          sub: session.user.sub,
          email: typeof session.user.email === "string" ? session.user.email : undefined,
          email_verified: session.user.email_verified === true,
          name: typeof session.user.name === "string" ? session.user.name : undefined,
        });
        const res = to(created ? "created" : undefined);
        res.cookies.set(COOKIE, token, {
          httpOnly: true,
          sameSite: "lax",
          path: "/",
          secure: new URL(base).protocol === "https:",
          maxAge: SESSION_SECONDS,
        });
        return res;
      } catch (err) {
        console.error("[auth0] couldn't sign in to a Clueless account:", err instanceof Error ? err.message : err);
        return to("unavailable");
      }
    },
  });
  return g.__cluelessAuth0;
}
