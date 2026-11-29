// Ask AI answer styles: the arms of the ML service's Thompson-sampling bandit ("<interest>:<style>").
// There's no onboarding for interests yet, so every arm uses the interest "general".

export const ANSWER_STYLES = {
  short: { label: "short answers", instruction: "keep it brief: 2 to 4 sentences, the key idea first." },
  step_by_step: {
    label: "step-by-step explanations",
    instruction: "explain step by step with a short numbered list, one idea per step.",
  },
  examples: {
    label: "worked examples",
    instruction: "start with a concrete worked example, then state the general idea in one sentence.",
  },
} as const;

/** One of the answer styles the bandit chooses between. */
export type AnswerStyle = keyof typeof ANSWER_STYLES;
/** Checks untrusted input (e.g. feedback from the browser) is a known style. */
export const isAnswerStyle = (v: unknown): v is AnswerStyle => typeof v === "string" && v in ANSWER_STYLES;
/** The bandit arm name for a style, in the ML service's "<interest>:<style>" format. */
export const styleArm = (style: AnswerStyle) => `general:${style}`;
