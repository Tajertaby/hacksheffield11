// Reading settings behind the Accessibility sliders: text size, letter spacing, line spacing,
// contrast and an easier-to-read font. Saved on this device and applied to <html> as CSS variables
// and classes (see globals.css), so they affect every page.

/** One person's reading settings. */
export interface Reading {
  /** Text size as a factor of the normal size (1 = 100%). */
  size: number;
  /** Extra space between letters, in em; words get twice as much. */
  letter: number;
  /** Line height (1.55 is the normal page setting). */
  line: number;
  /** 0 standard, 1 stronger, 2 maximum (black and white). */
  contrast: 0 | 1 | 2;
  /** Swap the fonts for Verdana, which many dyslexic readers find easier. */
  font: boolean;
}

/** The normal settings, used for "Reset" and when nothing is saved. */
export const DEFAULT_READING: Reading = { size: 1, letter: 0, line: 1.55, contrast: 0, font: false };

/** Slider ranges, shared by the menu and by the checks on saved values. */
export const READING_RANGE = {
  size: { min: 1, max: 1.75, step: 0.05 },
  letter: { min: 0, max: 0.2, step: 0.01 },
  line: { min: 1.4, max: 2.4, step: 0.05 },
} as const;

const KEY = "clueless:reading-v2";
const OLD_KEY = "clueless:reading"; // the earlier on/off list: largeText, spacedText, contrast

const clamp = (v: unknown, { min, max }: { min: number; max: number }, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

/** Read the saved settings, carrying over the old on/off choices the first time. */
export function loadReading(): Reading {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw) as Partial<Reading>;
      return {
        size: clamp(s.size, READING_RANGE.size, DEFAULT_READING.size),
        letter: clamp(s.letter, READING_RANGE.letter, DEFAULT_READING.letter),
        line: clamp(s.line, READING_RANGE.line, DEFAULT_READING.line),
        contrast: s.contrast === 1 || s.contrast === 2 ? s.contrast : 0,
        font: s.font === true,
      };
    }
    const old: unknown = JSON.parse(localStorage.getItem(OLD_KEY) || "[]");
    if (Array.isArray(old) && old.length) {
      return {
        ...DEFAULT_READING,
        size: old.includes("largeText") ? 1.25 : 1,
        letter: old.includes("spacedText") ? 0.05 : 0,
        font: old.includes("spacedText"),
        contrast: old.includes("contrast") ? 2 : 0,
      };
    }
  } catch {
    /* no storage: defaults */
  }
  return DEFAULT_READING;
}

/** Apply settings to the page right away. */
export function applyReading(r: Reading) {
  const html = document.documentElement;
  html.style.setProperty("--reading-size", String(r.size));
  html.style.setProperty("--reading-letter", r.letter ? `${r.letter}em` : "normal");
  html.style.setProperty("--reading-word", r.letter ? `${r.letter * 2}em` : "normal");
  html.style.setProperty("--reading-letter-em", `${r.letter}em`);
  html.style.setProperty("--reading-line", String(r.line));
  html.classList.toggle("readableFont", r.font);
  html.classList.toggle("readingSpaced", r.letter > 0);
  html.classList.toggle("contrastStrong", r.contrast === 1);
  html.classList.toggle("contrast", r.contrast === 2);
}

/** Save settings on this device (they last for this visit if storage is blocked). */
export function saveReading(r: Reading) {
  try {
    localStorage.setItem(KEY, JSON.stringify(r));
  } catch {
    /* lasts for this visit */
  }
}

/**
 * Runs in <head> before the page paints, so saved settings show from the first frame instead of the
 * text jumping size after load. Kept tiny and self-contained; the full logic is loadReading().
 */
export const READING_BOOT_SCRIPT = `try{var r=JSON.parse(localStorage.getItem("${KEY}")||"null");if(r){var h=document.documentElement,n=function(v,a,b,d){return typeof v=="number"&&isFinite(v)?Math.min(b,Math.max(a,v)):d},l=n(r.letter,0,0.2,0);h.style.setProperty("--reading-size",n(r.size,1,1.75,1));h.style.setProperty("--reading-letter",l?l+"em":"normal");h.style.setProperty("--reading-word",l?2*l+"em":"normal");h.style.setProperty("--reading-letter-em",l+"em");h.style.setProperty("--reading-line",n(r.line,1.4,2.4,1.55));if(r.font===true)h.classList.add("readableFont");if(l)h.classList.add("readingSpaced");if(r.contrast===1)h.classList.add("contrastStrong");if(r.contrast===2)h.classList.add("contrast")}}catch(e){}`;
