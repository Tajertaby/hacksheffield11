// Image generation for Ask AI, via a Gemini image model. Server-only.
const IMAGE_MODEL = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";

/** Either the image, or why there isn't one, so the chat can tell the student plainly. */
export type ImageResult =
  | { ok: true; data: Uint8Array; mediaType: string; caption?: string }
  | { ok: false; reason: "unavailable" | "refused" | "failed"; message: string };

/**
 * Creates one image from a prompt. Never throws: the chat tells the student what happened.
 * "unavailable" means the Gemini plan has no image quota (the free tier allows 0 images).
 */
export async function createImage(prompt: string, signal?: AbortSignal): Promise<ImageResult> {
  const key = process.env.GEMINI_API_KEY ?? process.env.GEMINI_KEY;
  if (!key) return { ok: false, reason: "unavailable", message: "Image creation isn't set up on this server." };
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${IMAGE_MODEL}:generateContent`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
        }),
        signal: signal ?? AbortSignal.timeout(60000),
      },
    );
    const body = (await response.json().catch(() => null)) as {
      error?: { code?: number; message?: string };
      candidates?: { content?: { parts?: { text?: string; inlineData?: { mimeType: string; data: string } }[] } }[];
      promptFeedback?: { blockReason?: string };
    } | null;
    if (response.status === 429 || response.status === 403 || response.status === 404) {
      console.error("[chat] image model unavailable:", response.status, body?.error?.message?.slice(0, 200));
      return {
        ok: false,
        reason: "unavailable",
        message:
          "Image creation isn't available on this server's Gemini plan right now (the free tier has no image quota).",
      };
    }
    if (!response.ok || !body) {
      console.error("[chat] image request failed:", response.status, body?.error?.message?.slice(0, 200));
      return { ok: false, reason: "failed", message: "The image couldn't be created. Try again in a moment." };
    }
    if (body.promptFeedback?.blockReason) {
      return { ok: false, reason: "refused", message: "That image request was blocked by the safety filter." };
    }
    const parts = body.candidates?.[0]?.content?.parts ?? [];
    const image = parts.find((p) => p.inlineData)?.inlineData;
    if (!image) return { ok: false, reason: "refused", message: "The model didn't return an image for that request." };
    const caption = parts
      .map((p) => p.text ?? "")
      .join(" ")
      .trim();
    return {
      ok: true,
      data: Uint8Array.from(Buffer.from(image.data, "base64")),
      mediaType: image.mimeType,
      caption: caption || undefined,
    };
  } catch (err) {
    console.error("[chat] image request error:", err instanceof Error ? err.message : String(err));
    return { ok: false, reason: "failed", message: "The image couldn't be created. Try again in a moment." };
  }
}
