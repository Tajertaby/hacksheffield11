// Turns a recorded spoken answer into text with Gemini. Used when the browser can't do speech
// recognition itself (some browsers, or after a network error).

import { apiError } from "@/shared/api-error";
import { generateText } from "ai";
import { geminiIngestModel, hasGeminiKey } from "@/shared/gemini";

/** Raw audio body in, { text } out. */
export async function POST(request: Request) {
  if (!hasGeminiKey()) return apiError("Voice transcription is unavailable.", 503);
  const mediaType = request.headers.get("content-type")?.split(";")[0];
  if (!mediaType || !["audio/mp4", "audio/webm", "audio/ogg"].includes(mediaType)) {
    return apiError("Unsupported recording format.", 415);
  }
  const limit = 4 * 1024 * 1024;
  if (Number(request.headers.get("content-length")) > limit) return apiError("Recording too large.", 413);
  const data = new Uint8Array(await request.arrayBuffer());
  if (!data.length) return apiError("The recording was empty.", 400);
  if (data.length > limit) return apiError("Recording too large.", 413);
  try {
    const result = await generateText({
      model: geminiIngestModel,
      abortSignal: AbortSignal.any([request.signal, AbortSignal.timeout(30000)]),
      system: "Transcribe the speaker verbatim. Return only the transcript. Return an empty string for silence.",
      messages: [{ role: "user", content: [{ type: "file", data, mediaType }] }],
    });
    if (!result.text.trim()) return apiError("No speech was detected. Please record again.", 422);
    return Response.json({ text: result.text.trim() });
  } catch {
    return apiError("Transcription is unavailable. Try again or type your answer.", 502);
  }
}
