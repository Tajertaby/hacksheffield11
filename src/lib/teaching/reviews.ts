import { accountFor } from "@/lib/auth/account";

export async function isTeachingAssistant(request: Request) {
  const account = await accountFor(request);
  return !!account && hasTaAccess(account.id);
}
export function hasTaAccess(accountId: string) {
  return (process.env.CLUELESS_TA_IDS ?? "").split(",").some((id) => id.trim() === accountId);
}
