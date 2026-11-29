// Read-only admin API: usage, feedback and contact messages, for admins only.
import { NextResponse } from "next/server";
import { accountFor } from "@/lib/auth/account";
import { adminOverview, isAdmin } from "@/lib/admin/stats";

/**
 * GET /api/admin → read-only overview for admins (ADMIN_USERNAMES). Everyone else gets a 404,
 * so the endpoint doesn't reveal that it exists.
 */
export async function GET(request: Request) {
  const account = await accountFor(request).catch(() => null);
  if (!isAdmin(account)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  try {
    return NextResponse.json(await adminOverview(), { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    console.error("[admin] overview failed:", err instanceof Error ? err.message : String(err));
    return NextResponse.json({ error: "Admin data is unavailable right now." }, { status: 503 });
  }
}
