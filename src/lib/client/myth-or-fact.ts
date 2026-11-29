// "Myth or Fact": a quick round built from a lecture's study pack. Key facts are true statements
// and misconceptions are the confident wrong ones Clueless plants, so no AI call is needed and the
// game works offline from a saved lecture.

import type { StudyPack } from "@/shared/contract";

/** One card: a statement and whether it's true. */
export interface Card {
  text: string;
  isFact: boolean;
  conceptId: string;
  conceptName: string;
}

/** Cards per round. */
export const ROUND_SIZE = 10;
/** Seconds per card, unless relaxed mode turns the timer off. */
export const SECONDS_PER_CARD = 8;

/** Settings shared by both games: relaxed mode (no timer, slower falling) and sound. */
export const RELAXED_KEY = "clueless:myth-relaxed";
/** "0" turns game sounds off. */
export const SOUND_KEY = "clueless:myth-sound";

function shuffle<T>(items: T[], random: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * A shuffled round of up to `size` cards, about half myths, spread across the lecture's ideas.
 * Fewer cards when the pack is small.
 */
export function buildDeck(pack: StudyPack, size = ROUND_SIZE, random = Math.random): Card[] {
  const all = pack.concepts.flatMap((c) => [
    ...c.keyFacts.map((text) => ({ text, isFact: true, conceptId: c.id, conceptName: c.name })),
    ...c.misconceptions.map((text) => ({ text, isFact: false, conceptId: c.id, conceptName: c.name })),
  ]);
  const myths = shuffle(
    all.filter((c) => !c.isFact),
    random,
  );
  const facts = shuffle(
    all.filter((c) => c.isFact),
    random,
  );
  const mythCount = Math.min(myths.length, Math.ceil(size / 2));
  const picked = [...myths.slice(0, mythCount), ...facts.slice(0, size - mythCount)];
  // Top up with spare myths if there weren't enough facts.
  if (picked.length < size) picked.push(...myths.slice(mythCount, mythCount + size - picked.length));
  return shuffle(picked, random);
}

/** Combo multiplier: ×2 from 3 right in a row, ×3 from 5. */
export const multiplier = (combo: number) => (combo >= 5 ? 3 : combo >= 3 ? 2 : 1);

/**
 * Points for one answer. 100 for a right answer, up to 50 more for answering fast, times the
 * combo multiplier (`combo` counts this answer). Wrong or timed-out answers score nothing.
 */
export function pointsFor(correct: boolean, timeLeft: number, combo: number): number {
  if (!correct) return 0;
  const speed = Math.max(0, Math.min(1, timeLeft));
  return Math.round((100 + 50 * speed) * multiplier(combo));
}
