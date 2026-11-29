// The three Cluelesses: Jess, Will and Charlie. Each has an ElevenLabs voice, a fallback browser
// voice, a sample line and an icon.

// Each ElevenLabs voice can be swapped without a code change: ELEVENLABS_VOICE_JESS, etc.

export type VoiceKey = "jess" | "will" | "charlie";

/** One persona's voice settings and look. */
export interface CluelessVoice {
  key: VoiceKey;
  name: string;
  vibe: string; // one-line description for the picker
  emoji: string;
  icon?: string;
  sample: string; // preview line, spoken in character
  elevenLabsVoiceId: string; // ElevenLabs premade voice
  // speechSynthesis fallback: nudge pitch/rate and prefer a matching system voice.
  fallback: { pitch: number; rate: number; prefer: RegExp };
}

/** All three personas, in display order. */
export const VOICES: CluelessVoice[] = [
  {
    key: "jess",
    name: "Jess",
    vibe: "Bright and bubbly, asks a million questions",
    emoji: "",
    icon: "/jess-flat.png",
    sample: "Hey! I totally missed that lecture. Can you walk me through it?",
    elevenLabsVoiceId: "cgSgspJ2msm6clMCkdW9", // Jessica: playful, bright, warm
    fallback: { pitch: 1.25, rate: 1.05, prefer: /samantha|female|zira|karen|moira|victoria|google us english/i },
  },
  {
    key: "will",
    name: "Will",
    vibe: "Laid-back, a bit sleepy, totally chill",
    emoji: "",
    icon: "/will-sleep.png",
    sample: "Yeah so, I kinda slept through that one. What did I miss?",
    elevenLabsVoiceId: "bIHbv24MWmeRgasZH58o", // Will: relaxed optimist
    fallback: { pitch: 0.9, rate: 0.92, prefer: /alex|daniel|male|david|fred|google uk english male/i },
  },
  {
    key: "charlie",
    name: "Charlie",
    vibe: "Hyped and confidently wrong",
    emoji: "",
    icon: "/charlie-purple.png",
    sample: "Mate, I reckon I already get it, but go on, explain it to me!",
    elevenLabsVoiceId: "IKne3meq5aSn9XLyUdCD", // Charlie: deep, confident, energetic (Australian)
    fallback: { pitch: 1.05, rate: 1.15, prefer: /lee|karen|australia|en-au|tom|oliver/i },
  },
];

/** Charlie, the default persona. */
export const DEFAULT_VOICE: VoiceKey = "charlie";

/** A persona by key, falling back to the default for unknown keys. */
export function getVoice(key: string | null | undefined): CluelessVoice {
  return VOICES.find((v) => v.key === key) ?? VOICES.find((v) => v.key === DEFAULT_VOICE)!;
}

/** Checks untrusted input is a known persona. */
export const isVoiceKey = (k: unknown): k is VoiceKey => VOICES.some((v) => v.key === k);
