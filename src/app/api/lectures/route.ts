import { NextResponse } from "next/server";
import { cleanText, LIMITS, screenText } from "@/guardrails/screen";
import { getDb } from "@/lib/db";
import { hasGeminiKey } from "@/shared/gemini";
import { ingestLecture, type IngestInput } from "@/mastra/workflows/ingest";

export const maxDuration = 300;

// Gemini inline-data requests are capped at ~20 MB. Larger files would need the Files API.
const MAX_INLINE_BYTES = 19 * 1024 * 1024;

// Browsers send application/octet-stream when they don't know the type, so guess from the name.
const mediaTypeOf = (file: File) =>
  file.type && file.type !== "application/octet-stream" ? file.type : guessType(file.name);

async function toInline(file: File) {
  return {
    base64: Buffer.from(await file.arrayBuffer()).toString("base64"),
    mediaType: mediaTypeOf(file),
    name: cleanText(file.name, LIMITS.title),
  };
}

function parseTranscript(raw: string): { start: number; end: number; text: string }[] | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(data) || data.length > LIMITS.transcriptSegments) return null;
  const out = [];
  for (const s of data) {
    const { start, end, text } = (s ?? {}) as Record<string, unknown>;
    if (typeof start !== "number" || typeof end !== "number" || typeof text !== "string") return null;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start) return null;
    const clean = cleanText(text, LIMITS.segmentText);
    if (clean) out.push({ start, end, text: clean });
  }
  return out;
}

function guessType(name: string) {
  const ext = name.split(".").pop()?.toLowerCase();
  return (
    {
      mp3: "audio/mpeg",
      m4a: "audio/mp4",
      mp4: "audio/mp4",
      wav: "audio/wav",
      webm: "audio/webm",
      ogg: "audio/ogg",
      pdf: "application/pdf",
    }[ext ?? ""] ?? "application/octet-stream"
  );
}

export async function POST(request: Request) {
  if (!hasGeminiKey()) return NextResponse.json({ error: "Ingest needs GEMINI_API_KEY" }, { status: 503 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart/form-data" }, { status: 400 });
  }
  // The title goes into the ingest prompt and is shown to students, so screen it like anything else they type.
  const title = cleanText(String(form.get("title") ?? ""), LIMITS.title) || "Untitled lecture";
  if (screenText(title)) {
    return NextResponse.json(
      { error: "Please use a plain lecture title, e.g. “COM2004 Week 5: Hash Maps”." },
      { status: 400 },
    );
  }
  const audio = form.get("audio");
  const slides = form.get("slides");
  const transcriptRaw = form.get("transcript");

  const input: IngestInput = { title };
  if (typeof transcriptRaw === "string" && transcriptRaw.trim()) {
    const transcript = parseTranscript(transcriptRaw);
    if (!transcript) {
      return NextResponse.json(
        { error: `transcript must be JSON [{start,end,text}] with up to ${LIMITS.transcriptSegments} segments` },
        { status: 400 },
      );
    }
    input.transcript = transcript;
  }
  if (audio instanceof File && audio.size > 0 && !/^(audio|video)\//.test(mediaTypeOf(audio))) {
    return NextResponse.json({ error: "Upload the recording as an audio or video file." }, { status: 415 });
  }
  const totalBytes = (audio instanceof File ? audio.size : 0) + (slides instanceof File ? slides.size : 0);
  if (totalBytes > MAX_INLINE_BYTES) {
    return NextResponse.json({ error: "Upload up to 19 MB in total." }, { status: 413 });
  }
  if (slides instanceof File && slides.size > 0) {
    const file = await toInline(slides);
    if (file.mediaType !== "application/pdf") {
      return NextResponse.json({ error: "Export your slides as a PDF and upload that file." }, { status: 400 });
    }
    input.slides = file;
  }
  if (audio instanceof File && audio.size > 0) input.audio = await toInline(audio);
  if (!input.audio && !input.slides && !input.transcript?.length) {
    return NextResponse.json({ error: "Add lecture slides or a recording." }, { status: 400 });
  }

  try {
    const started = Date.now();
    const pack = await ingestLecture(input);
    await getDb().saveStudyPack(pack);
    console.log(`[ingest] "${pack.title}" → ${pack.concepts.length} concepts in ${Date.now() - started}ms`);
    return NextResponse.json(pack);
  } catch (err) {
    console.error("[ingest] failed:", err);
    return NextResponse.json({ error: `Couldn't build a study pack: ${(err as Error).message}` }, { status: 500 });
  }
}
