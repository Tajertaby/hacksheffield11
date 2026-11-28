import { accountFor } from "@/lib/auth/account";
import { loadProfile } from "@/lib/teaching/profile";
import { apiError } from "@/shared/api-error";
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params,
      account = await accountFor(req);
    if (!account || account.id !== id) return apiError("Profile not found.", 404);
    return Response.json(
      { profile: await loadProfile(id), name: account.fullName ?? account.username },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch {
    return apiError("The profile is temporarily unavailable.", 503);
  }
}
