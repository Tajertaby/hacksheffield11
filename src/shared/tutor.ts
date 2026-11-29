// Shared dialogue and feedback types for the lecture tutor.

export type TutorMessage = { role: "tutor" | "student"; text: string };
export type TutorEvidence = { explained: boolean; applied: boolean };
export type TutorReply = { evidence: TutorEvidence; reply: string };

/** Where every topic starts: nothing explained, nothing applied yet. */
export const noEvidence: TutorEvidence = { explained: false, applied: false };
