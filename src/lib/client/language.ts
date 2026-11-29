// The languages Clueless can teach in, and an offline detector for a lecture's language so Clueless
// speaks and listens in the right one.

// The languages Clueless offers, and a small offline detector for a lecture's language.

export interface Language {
  code: string; // ISO 639-1, used for the website and the translator
  speech: string; // BCP 47 tag for speech recognition and the browser voice
  name: string; // in its own language, as shown in pickers
  english: string;
  rtl?: boolean;
}

/** Supported languages with their speech codes and names in their own language. */
export const LANGUAGES: Language[] = [
  { code: "en", speech: "en-GB", name: "English", english: "English" },
  { code: "es", speech: "es-ES", name: "Español", english: "Spanish" },
  { code: "fr", speech: "fr-FR", name: "Français", english: "French" },
  { code: "de", speech: "de-DE", name: "Deutsch", english: "German" },
  { code: "it", speech: "it-IT", name: "Italiano", english: "Italian" },
  { code: "pt", speech: "pt-PT", name: "Português", english: "Portuguese" },
  { code: "el", speech: "el-GR", name: "Ελληνικά", english: "Greek" },
  { code: "tr", speech: "tr-TR", name: "Türkçe", english: "Turkish" },
  { code: "pl", speech: "pl-PL", name: "Polski", english: "Polish" },
  { code: "ar", speech: "ar-SA", name: "العربية", english: "Arabic", rtl: true },
  { code: "zh", speech: "zh-CN", name: "中文", english: "Chinese" },
  { code: "hi", speech: "hi-IN", name: "हिन्दी", english: "Hindi" },
];

/** The language for a code, falling back to English. */
export const languageFor = (code: string | null | undefined) => LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];

// Frequent short words that are distinctive for each Latin-script language.
const STOPWORDS: Record<string, string[]> = {
  en: ["the", "and", "is", "of", "to", "in", "that", "it", "with", "for", "are", "this", "when", "each"],
  es: ["el", "la", "de", "que", "y", "en", "los", "las", "es", "por", "una", "con", "para", "del"],
  fr: ["le", "la", "les", "de", "des", "et", "est", "une", "que", "dans", "pour", "pas", "du", "sur"],
  de: ["der", "die", "das", "und", "ist", "nicht", "ein", "eine", "mit", "den", "zu", "von", "auf", "sich"],
  it: ["il", "di", "che", "e", "la", "per", "un", "una", "non", "sono", "gli", "del", "con", "della"],
  pt: ["o", "de", "que", "e", "do", "da", "em", "um", "para", "uma", "os", "não", "com", "são"],
  tr: ["ve", "bir", "bu", "için", "ile", "olarak", "da", "de", "olan", "gibi", "çok", "daha", "her", "ne"],
  pl: ["i", "w", "nie", "się", "na", "jest", "że", "z", "do", "to", "jak", "co", "dla", "przez"],
};

/**
 * Best guess at the language of a piece of text (e.g. a study pack's titles and facts).
 * Non-Latin scripts are recognised by their characters; Latin languages by common words.
 */
export function detectLanguage(text: string): string {
  const letters = text.replace(/[\s\d\p{P}\p{S}]/gu, "");
  if (!letters) return "en";
  const share = (re: RegExp) => (letters.match(re)?.length ?? 0) / letters.length;
  if (share(/\p{Script=Greek}/gu) > 0.3) return "el";
  if (share(/\p{Script=Arabic}/gu) > 0.3) return "ar";
  if (share(/\p{Script=Han}/gu) > 0.2) return "zh";
  if (share(/\p{Script=Devanagari}/gu) > 0.3) return "hi";

  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  let best = "en";
  let bestScore = 0;
  for (const [code, list] of Object.entries(STOPWORDS)) {
    const set = new Set(list);
    const score = words.reduce((n, w) => n + (set.has(w) ? 1 : 0), 0);
    if (score > bestScore) {
      best = code;
      bestScore = score;
    }
  }
  // Letters only some languages use break near-ties.
  if (/[ñ¿¡]/.test(text) && bestScore < 3) return "es";
  if (/[ąęłńśźż]/i.test(text)) return "pl";
  if (/[ğış]/i.test(text)) return "tr";
  return best;
}
