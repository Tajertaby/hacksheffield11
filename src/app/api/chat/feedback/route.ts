// The 👍/👎 under an Ask AI answer. It's the reward for the ML service's bandit, which learns how
// each student likes things explained.

import { apiError } from "@/shared/api-error";
import { NextResponse } from "next/server";
import { ownerFor } from "@/lib/auth/limits";
import { isAnswerStyle, styleArm, ANSWER_STYLES } from "@/lib/chat/styles";
import { armStats, rewardArm } from "@/lib/ml/client";

/** GET /api/chat/feedback → the style the bandit currently favours for you (null without the ML service). */
export async function GET(request: Request) {
  const owner = await ownerFor(request);
  if (!owner) return NextResponse.json({ favourite: null });
  const stats = (await armStats(owner.id))?.stats.filter((s) => s.successes + s.failures > 0) ?? [];
  if (!stats.length) return NextResponse.json({ favourite: null });
  const best = stats.reduce((a, b) => (b.mean > a.mean ? b : a));
  const style = best.arm.split(":")[1];
  return NextResponse.json({
    favourite: isAnswerStyle(style) ? { style, label: ANSWER_STYLES[style].label, mean: best.mean } : null,
  });
}

/** POST /api/chat/feedback { style, helpful } → reward (1) or not (0) for that answer style. */
export async function POST(request: Request) {
  const owner = await ownerFor(request);
  const body = (await request.json().catch(() => null)) as { style?: unknown; helpful?: unknown } | null;
  if (!owner || !isAnswerStyle(body?.style) || typeof body?.helpful !== "boolean") {
    return apiError("Invalid feedback.", 400);
  }
  const saved = await rewardArm(owner.id, styleArm(body.style), body.helpful ? 1 : 0);
  return NextResponse.json({ ok: Boolean(saved) });
}
