// Who counts as a teaching assistant.

import { accountFor } from "@/lib/auth/account";

/** True when the signed-in account is a TA. */
export async function isTeachingAssistant(request: Request) {
  const account = await accountFor(request);
  return !!account && hasTaAccess(account.id);
}
/** TAs are the account ids listed in CLUELESS_TA_IDS. */
export function hasTaAccess(accountId: string) {
  return (process.env.CLUELESS_TA_IDS ?? "").split(",").some((id) => id.trim() === accountId);
}
