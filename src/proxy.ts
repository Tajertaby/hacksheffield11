import { NextResponse } from "next/server";
import { getAuth0 } from "@/lib/auth/auth0";

// Only Auth0's own routes (/auth/login, /auth/callback, /auth/logout...) go through here.
export async function proxy(request: Request) {
  const auth0 = getAuth0();
  return auth0 ? await auth0.middleware(request) : NextResponse.next();
}

export const config = { matcher: ["/auth/:path*"] };
