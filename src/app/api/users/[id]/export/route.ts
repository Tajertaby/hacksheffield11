import { accountFor } from "@/lib/auth/account";
import { GET as exportData } from "@/app/api/me/route";
import { apiError } from "@/shared/api-error";
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params,
      account = await accountFor(req);
    if (!account || account.id !== id) return apiError("Profile not found.", 404);
    return await exportData(req);
  } catch {
    return apiError("The export is temporarily unavailable.", 503);
  }
}
