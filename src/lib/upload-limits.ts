// Upload size limits, shared by the upload form and POST /api/lectures so they always agree.
// Files go to Gemini inline, base64 encoded. Gemini accepts up to 100 MB per request after encoding,
// which grows files by a third, and 50 MB for PDFs. These limits leave headroom under both.

const MB = 1024 * 1024;

/** Slides and recording together, in MB. */
export const MAX_UPLOAD_MB = 70;
/** The slides PDF on its own, in MB. */
export const MAX_SLIDES_MB = 35;

/** The reason an upload is too big, or null when it fits. */
export function uploadTooBig(audioBytes: number, slidesBytes: number): string | null {
  if (slidesBytes > MAX_SLIDES_MB * MB) return `Slides can be up to ${MAX_SLIDES_MB} MB.`;
  if (audioBytes + slidesBytes > MAX_UPLOAD_MB * MB) return `Upload up to ${MAX_UPLOAD_MB} MB in total.`;
  return null;
}
