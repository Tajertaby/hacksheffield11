// Shareable results. The link itself carries the few numbers the student chose to share (lecture
// title, mistakes caught, overall score), so sharing never exposes a private report and works for
// guests whose sessions aren't saved. Anyone could edit the numbers in a link; that's fine for a brag
// card, so nothing here is treated as proof. Runs in the browser and on the server.

/** What a shared result shows. */
export interface SharedResult {
  title: string;
  caught: number;
  planted: number;
  score: number; // 0–100
}

const MAX_TITLE = 80;

const clampInt = (v: unknown, max: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : null;

function toBase64Url(text: string) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(code: string) {
  const binary = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

/** The link-safe code for a result (base64url JSON). */
export function encodeResult(r: SharedResult): string {
  return toBase64Url(JSON.stringify({ t: r.title.slice(0, MAX_TITLE), c: r.caught, p: r.planted, s: r.score }));
}

/** Reads a code back, or null if it's damaged or out of range. */
export function decodeResult(code: string): SharedResult | null {
  if (code.length > 400 || !/^[A-Za-z0-9_-]+$/.test(code)) return null;
  try {
    const raw = JSON.parse(fromBase64Url(code)) as Record<string, unknown>;
    const title = typeof raw.t === "string" ? raw.t.replace(/\s+/g, " ").trim().slice(0, MAX_TITLE) : "";
    const planted = clampInt(raw.p, 20);
    const caught = clampInt(raw.c, 20);
    const score = clampInt(raw.s, 100);
    if (!title || planted === null || caught === null || score === null || caught > planted) return null;
    return { title, caught, planted, score };
  } catch {
    return null;
  }
}

/** One line for the card and the link preview, e.g. "Caught 3 of 4 planted mistakes · 82% understood". */
export function resultLine(r: SharedResult): string {
  const mistakes = r.planted
    ? `Caught ${r.caught} of ${r.planted} planted mistake${r.planted === 1 ? "" : "s"}`
    : "No planted mistakes this time";
  return `${mistakes} · ${r.score}% understood`;
}
