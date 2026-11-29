// Shared Gemini model. Server-only: never import from client components.
import { createGoogleGenerativeAI } from "@ai-sdk/google";

const google = createGoogleGenerativeAI({
  // GEMINI_KEY accepted as an alias.
  apiKey: process.env.GEMINI_API_KEY ?? process.env.GEMINI_KEY,
});

// Fast model for turns, to hit the < 2.5s latency target (benchmarked: median ~1s, steadier than 3.1-flash-lite).
export const GEMINI_MODEL_ID = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
/** The fast model for turns, chosen to keep replies under the latency target. */
export const geminiModel = google(GEMINI_MODEL_ID);

// Ingest isn't latency-sensitive and only makes 2 calls per lecture, so use a stronger model.
export const GEMINI_INGEST_MODEL_ID = process.env.GEMINI_INGEST_MODEL || "gemini-3.8-flash";
/** A stronger model for ingest, which runs rarely and isn't latency-sensitive. */
export const geminiIngestModel = google(GEMINI_INGEST_MODEL_ID);

/** True when a Gemini key is configured; without one the app falls back to heuristics. */
export const hasGeminiKey = () => Boolean(process.env.GEMINI_API_KEY ?? process.env.GEMINI_KEY);

// Lite models accept "minimal"; full flash models (e.g. 3.8) reject it and need "low".
const THINKING_LEVEL = (process.env.GEMINI_THINKING_LEVEL || (GEMINI_MODEL_ID.includes("lite") ? "minimal" : "low")) as
  "minimal" | "low" | "medium" | "high";

/** Provider options that switch off (or minimise) "thinking" for latency-sensitive calls. */
export const fastGoogleOptions = {
  google: GEMINI_MODEL_ID.startsWith("gemini-2")
    ? { thinkingConfig: { thinkingBudget: 0 } }
    : { thinkingConfig: { thinkingLevel: THINKING_LEVEL } },
};
