import { NextResponse } from "next/server";
import { cleanText, LIMITS, screenText } from "@/guardrails/screen";
import { getVoice, isVoiceKey } from "@/shared/voices";
const MODEL_ID = process.env.ELEVENLABS_MODEL_ID || "eleven_flash_v2_5"; // lowest-latency model
const MAX_CHARS = LIMITS.ttsText;

export async function POST(request: Request) {
  const apiKey = process.env.ELEVENLABS_API_KEY ?? process.env.ELEVENLABS_KEY;
  if (!apiKey) return NextResponse.json({ error: "TTS not configured" }, { status: 503 });

  const body = (await request.json().catch(() => null)) as { text?: unknown; voice?: string } | null;
  const text = typeof body?.text === "string" ? cleanText(body.text, MAX_CHARS) : "";
  if (!text) return NextResponse.json({ error: "text is required" }, { status: 400 });
  // Anyone can call this route, so don't let it voice harmful text on our ElevenLabs account.
  const flagged = screenText(text);
  if (flagged === "unsafe" || flagged === "manipulation") {
    return NextResponse.json({ error: "text not allowed" }, { status: 400 });
  }
  if (body?.voice !== undefined && !isVoiceKey(body.voice)) {
    return NextResponse.json({ error: "unknown voice" }, { status: 400 });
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
      return NextResponse.json({ error: "TTS failed" }, { status: 502 });
    }
    return new Response(res.body, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
  } catch (err) {
    console.error("[tts] error:", (err as Error).message);
    return NextResponse.json({ error: "TTS failed" }, { status: 502 });
  }
}
