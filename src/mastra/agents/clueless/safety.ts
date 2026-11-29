// Gemini's content filters, set explicitly instead of relying on defaults, because Clueless talks
// to students.

/** Gemini's own content filters, set explicitly rather than relying on the model's defaults. */
export const SAFETY_SETTINGS = (
  [
    "HARM_CATEGORY_HARASSMENT",
    "HARM_CATEGORY_HATE_SPEECH",
    "HARM_CATEGORY_SEXUALLY_EXPLICIT",
    "HARM_CATEGORY_DANGEROUS_CONTENT",
  ] as const
).map((category) => ({ category, threshold: "BLOCK_MEDIUM_AND_ABOVE" as const }));
