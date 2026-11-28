import { generateText } from "ai";
import { geminiIngestModel, hasGeminiKey } from "@/shared/gemini";

export async function POST(request: Request) {
  if (!hasGeminiKey()) return new Response("Voice transcription is unavailable.", { status: 503 });
  const mediaType = request.headers.get("content-type")?.split(";")[0];
  if (!mediaType || !["audio/mp4", "audio/webm", "audio/ogg"].includes(mediaType)) {
    return new Response("Unsupported recording format.", { status: 415 });
  }
  const limit = 4 * 1024 * 1024;
  if (Number(request.headers.get("content-length")) > limit)
    return new Response("Recording too large.", { status: 413 });
  const data = new Uint8Array(await request.arrayBuffer());
  if (!data.length) return new Response("The recording was empty.", { status: 400 });
  if (data.length > limit) return new Response("Recording too large.", { status: 413 });
  try {
    const result = await generateText({
      model: geminiIngestModel,
      abortSignal: AbortSignal.any([request.signal, AbortSignal.timeout(30000)]),
      system: "Transcribe the speaker verbatim. Return only the transcript. Return an empty string for silence.",
      messages: [{ role: "user", content: [{ type: "file", data, mediaType }] }],
    });
    if (!result.text.trim()) return new Response("No speech was detected. Please record again.", { status: 422 });
    return Response.json({ text: result.text.trim() });
  } catch {
    return new Response("Transcription is unavailable. Try again or type your answer.", { status: 502 });
  }
}
