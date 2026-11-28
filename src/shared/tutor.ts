import { DEMO_LECTURE_ID } from "./fixtures/demo-pack";
import type { Concept } from "./contract";

export type TutorMessage = { role: "tutor" | "student"; text: string };
export type TutorEvidence = { explained: boolean; applied: boolean };
export type TutorReply = { evidence: TutorEvidence; reply: string };

export const noEvidence: TutorEvidence = { explained: false, applied: false };

export function openingQuestion(lectureId: string, concept: Concept) {
  if (lectureId === DEMO_LECTURE_ID && concept.id === "collisions")
    return "If two different keys land in the same bucket, what should happen to their values?";
  return `What do you already know about ${concept.name.toLowerCase()}?`;
}
