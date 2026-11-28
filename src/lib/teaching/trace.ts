import type { AgentTrace, TurnResponse } from "@/shared/contract";
import { accountPool } from "@/lib/auth/account";
export interface TraceRecord {
  conceptId: string;
  score: number;
  turnId: string;
  steps: AgentTrace[];
  confidence: number | null;
  citations: { start: number; end: number }[];
  move: TurnResponse["move"];
}
const guest = new Map<string, { expires: number; records: TraceRecord[] }>();
export async function saveTrace(sessionId: string, record: TraceRecord) {
  if (sessionId.startsWith("acct-")) {
    await accountPool().query("INSERT INTO teaching_traces(turn_id,session_id,data) VALUES($1,$2,$3)", [
      record.turnId,
      sessionId,
      record,
    ]);
    return;
  }
  for (const [id, value] of guest) if (value.expires < Date.now()) guest.delete(id);
  if (guest.size >= 2048 && !guest.has(sessionId)) {
    const oldest = guest.keys().next();
    if (!oldest.done) guest.delete(oldest.value);
  }
  guest.set(sessionId, {
    expires: Date.now() + 6 * 3600000,
    records: [...(guest.get(sessionId)?.records ?? []).slice(-63), record],
  });
}
export function forgetGuestTrace(id: string) {
  guest.delete(id);
}
export async function readTraces(sessionId: string): Promise<TraceRecord[]> {
  if (sessionId.startsWith("acct-"))
    return (
      await accountPool().query("SELECT data FROM teaching_traces WHERE session_id=$1 ORDER BY created_at,turn_id", [
        sessionId,
      ])
    ).rows.map((row) => row.data);
  const entry = guest.get(sessionId);
  return entry && entry.expires > Date.now() ? entry.records : [];
}
