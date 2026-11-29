// Types and starting points shared by the tutor route and the tutor screen.

import { DEMO_LECTURE_ID } from "./fixtures/demo-pack";
import type { Concept } from "./contract";

export type TutorMessage = { role: "tutor" | "student"; text: string };
export type TutorEvidence = { explained: boolean; applied: boolean };
export type TutorReply = { evidence: TutorEvidence; reply: string };

/** Where every topic starts: nothing explained, nothing applied yet. */
export const noEvidence: TutorEvidence = { explained: false, applied: false };

/**
 * The tutor's first question for a topic. It asks what the student already knows, so teaching
 * starts from their understanding rather than a lecture.
 */
export function openingQuestion(lectureId: string, concept: Concept) {
  if (lectureId === DEMO_LECTURE_ID && concept.id === "collisions")
    return "If two different keys land in the same bucket, what should happen to their values?";
  return `What do you already know about ${concept.name.toLowerCase()}?`;
}
