// "Explain it my way" on the report: a short explanation of one idea, shaped by the student's
// chosen style and interests when they have a profile.

import { apiError } from "@/shared/api-error";
import { getGuestDb } from "@/lib/db";
import { privateSession } from "@/lib/auth/account";
import { loadProfile } from "@/lib/teaching/profile";

import { explainConcept } from "@/shared/explanation";
/** One concept's explanation for a session the asker owns. */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams,
    id = params.get("sessionId") ?? "",
    conceptId = params.get("conceptId");
  if (!id || !conceptId) return apiError("Choose a report and concept.", 400, "invalid_request");
  try {
    const owned = id.startsWith("acct-") ? await privateSession(req, id) : null;
    const db = owned?.db ?? getGuestDb();
    const session = id.startsWith("acct-") ? owned?.session : await db.getSession(id);
    if (!session) return apiError("Session not found.", 404, "not_found");
    const concept = (await db.getStudyPack(session.lectureId))?.concepts.find((c) => c.id === conceptId);
    if (!concept) return apiError("Concept not found.", 404, "not_found");
    return Response.json(
      { explanation: explainConcept(concept, owned ? await loadProfile(session.userId) : null) },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch {
    return apiError("Couldn’t load the explanation.", 503, "unavailable");
  }
}
