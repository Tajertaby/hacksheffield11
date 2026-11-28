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

export type AnswerStyle = keyof typeof ANSWER_STYLES;
export const isAnswerStyle = (v: unknown): v is AnswerStyle => typeof v === "string" && v in ANSWER_STYLES;
export const styleArm = (style: AnswerStyle) => `general:${style}`;
