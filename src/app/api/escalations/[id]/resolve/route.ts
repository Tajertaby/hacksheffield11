// A teaching assistant resolves a review: they set the score and write guidance, which Clueless
// delivers on the student's next turn.

import { apiError } from "@/shared/api-error";
import { z } from "zod";
import { accountPool } from "@/lib/auth/account";
import { isTeachingAssistant } from "@/lib/teaching/reviews";
const resolution = z.object({ score: z.number().min(0).max(1), guidance: z.string().trim().min(1).max(360) });
/** Resolves one pending review. Only accounts in CLUELESS_TA_IDS may call it. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (req.headers.get("x-clueless-account") !== "1" || !(await isTeachingAssistant(req)))
      return apiError("A teaching assistant account is required.", 403, "forbidden");
    const { id } = await params;
    const data = resolution.safeParse(await req.json().catch(() => null));
    if (!z.uuid().safeParse(id).success || !data.success)
      return apiError("Enter guidance and a score between zero and one.", 400, "invalid_resolution");
    const result = await accountPool().query(
      "UPDATE teaching_reviews SET resolved_at=now(),score=$2,guidance=$3 WHERE id=$1 AND resolved_at IS NULL RETURNING id",
      [id, data.data.score, data.data.guidance],
    );
    if (!result.rowCount) return apiError("This review is no longer pending.", 409, "not_pending");
    return Response.json({ resolved: true });
  } catch {
    return apiError("The resolution could not be saved.", 503, "unavailable");
  }
}
