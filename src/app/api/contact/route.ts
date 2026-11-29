// The contact form. Messages are stored for the team to read on /admin; there's no email sending,
// so nothing can be used to spam. A hidden field catches bots and each device can send a few
// messages per ten minutes.

import { apiError } from "@/shared/api-error";
import { NextResponse } from "next/server";
import { accountFor, accountPool } from "@/lib/auth/account";
import { clientKey, takeAttempt } from "@/lib/auth/limits";

const TOPICS = ["bug", "voice", "account", "question", "other"] as const;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PER_WINDOW = 5; // messages per device/network per 10 minutes

const json = (body: unknown, status = 200) => NextResponse.json(body, { status });
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** POST /api/contact → save a problem report for the team. */
export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return apiError("Send the form as JSON.", 415);
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return apiError("Send the form as JSON.", 400);
  // Hidden field people never see; bots fill it in. Pretend it worked.
  if (str(body.website, 200)) return json({ ok: true });

  const email = str(body.email, 254).toLowerCase();
  const name = str(body.name, 80);
  const topic = str(body.topic, 20);
  const page = str(body.page, 200);
  const message = str(body.message, 4000);
  if (!EMAIL.test(email)) return apiError("Enter an email address so we can reply.", 400);
  if (!(TOPICS as readonly string[]).includes(topic)) return apiError("Choose what this is about.", 400);
  if (message.length < 10) return apiError("Tell us a bit more (at least 10 characters).", 400);

  if (!process.env.DATABASE_URL) {
    // Local demo without a database: the message goes to the server log instead.
    console.info("[contact] message (no database configured):", { email, name, topic, page, message });
    return json({ ok: true });
  }
  try {
    if (!(await takeAttempt("contact:" + clientKey(request), PER_WINDOW))) {
      return apiError("You've sent several messages already. Try again in ten minutes.", 429);
    }
    const account = await accountFor(request).catch(() => null);
    await accountPool().query(
      "INSERT INTO contact_messages(account_id,name,email,topic,page,message,user_agent) VALUES($1,$2,$3,$4,$5,$6,$7)",
      [
        account?.id ?? null,
        name || null,
        email,
        topic,
        page || null,
        message,
        request.headers.get("user-agent")?.slice(0, 300) ?? null,
      ],
    );
    return json({ ok: true });
  } catch (err) {
    console.error("[contact] couldn't save message:", err instanceof Error ? err.message : String(err));
    return apiError("We couldn't send your message just now. Try again in a minute.", 503);
  }
}
