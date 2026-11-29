// Clueless's voice: text to speech with ElevenLabs in the chosen persona's voice. If it fails, the
// browser's own speech takes over, so Clueless is never silent.

import { apiError } from "@/shared/api-error";
import { cleanText, LIMITS, screenText } from "@/guardrails/screen";
import { getVoice, isVoiceKey } from "@/shared/voices";
const MODEL_ID = process.env.ELEVENLABS_MODEL_ID || "eleven_flash_v2_5"; // lowest-latency model
const MAX_CHARS = LIMITS.ttsText;

/** { text, voice } in, MP3 audio out. */
export async function POST(request: Request) {
  const apiKey = process.env.ELEVENLABS_API_KEY ?? process.env.ELEVENLABS_KEY;
  if (!apiKey) return apiError("TTS not configured", 503);

  const body = (await request.json().catch(() => null)) as { text?: unknown; voice?: string } | null;
  const text = typeof body?.text === "string" ? cleanText(body.text, MAX_CHARS) : "";
  if (!text) return apiError("text is required", 400);
  // Anyone can call this route, so don't let it voice harmful text on our ElevenLabs account.
  const flagged = screenText(text);
  if (flagged === "unsafe" || flagged === "manipulation") {
    return apiError("text not allowed", 400);
  }
  if (body?.voice !== undefined && !isVoiceKey(body.voice)) {
    return apiError("unknown voice", 400);
  }

  // Per-voice override (ELEVENLABS_VOICE_JESS, ...); ELEVENLABS_VOICE_ID still overrides the default voice.
  const voice = getVoice(body?.voice);
  const voiceId =
    process.env[`ELEVENLABS_VOICE_${voice.key.toUpperCase()}`] ||
    (body?.voice === undefined ? process.env.ELEVENLABS_VOICE_ID : undefined) ||
    voice.elevenLabsVoiceId;
  try {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/stream?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: { "xi-api-key": apiKey, "content-type": "application/json", accept: "audio/mpeg" },
        body: JSON.stringify({ text, model_id: MODEL_ID }),
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!res.ok || !res.body) {
      console.error(`[tts] ElevenLabs ${res.status}: ${(await res.text().catch(() => "")).slice(0, 200)}`);
      return apiError("TTS failed", 502);
    }
    return new Response(res.body, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
  } catch (err) {
    console.error("[tts] error:", (err as Error).message);
    return apiError("TTS failed", 502);
  }
}
