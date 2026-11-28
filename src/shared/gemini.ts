// Shared Gemini model. Server-only: never import from client components.
import { createGoogleGenerativeAI } from "@ai-sdk/google";

const google = createGoogleGenerativeAI({
  apiKey: process.env.GEMINI_API_KEY,
});

// Fast model by default to hit the < 2.5s turn latency target.
export const GEMINI_MODEL_ID = process.env.GEMINI_MODEL || "gemini-2.5-flash";

export const geminiModel = google(GEMINI_MODEL_ID);
