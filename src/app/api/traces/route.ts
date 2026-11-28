import { apiError } from "@/shared/api-error";
import { ownerFor } from "@/lib/auth/limits";
import { getGuestDb } from "@/lib/db";
import { privateSession } from "@/lib/auth/account";
import { readTraces } from "@/lib/teaching/trace";
export async function GET(req: Request) {
  try {
    const id = new URL(req.url).searchParams.get("sessionId") ?? "";
    const owner = await ownerFor(req);
    const session = id.startsWith("acct-")
      ? (await privateSession(req, id))?.session
      : await getGuestDb().getSession(id);
    if (!owner || !session || session.userId !== owner.id)
      return Response.json({ error: { code: "not_found", message: "Session not found." } }, { status: 404 });
    return Response.json({ turns: await readTraces(id) }, { headers: { "cache-control": "private, no-store" } });
  } catch {
    return apiError("The service is temporarily unavailable.", 503);
  }
}
