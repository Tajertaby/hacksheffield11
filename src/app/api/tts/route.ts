// POST {text} → audio/mpeg via ElevenLabs. Any failure returns a non-2xx status and the
// client falls back to the browser's speechSynthesis, so the demo keeps talking.
import { NextResponse } from "next/server";

const DEFAULT_VOICE_ID = "JBFqnCBsd6RMkjVDRZzb"; // ElevenLabs premade voice
const MODEL_ID = process.env.ELEVENLABS_MODEL_ID || "eleven_flash_v2_5"; // lowest-latency model
const MAX_CHARS = 400; // Clueless replies are 2 short sentences

export async function POST(request: Request) {
  const apiKey = process.env.ELEVENLABS_API_KEY ?? process.env.ELEVENLABS_KEY;
  if (!apiKey) return NextResponse.json({ error: "TTS not configured" }, { status: 503 });

  const body = (await request.json().catch(() => null)) as { text?: string } | null;
  const text = body?.text?.trim();
  if (!text) return NextResponse.json({ error: "text is required" }, { status: 400 });

  const voiceId = process.env.ELEVENLABS_VOICE_ID || DEFAULT_VOICE_ID;
  try {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/stream?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: { "xi-api-key": apiKey, "content-type": "application/json", accept: "audio/mpeg" },
        body: JSON.stringify({ text: text.slice(0, MAX_CHARS), model_id: MODEL_ID }),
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
