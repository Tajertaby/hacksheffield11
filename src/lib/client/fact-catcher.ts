// Rules for Fact Catcher, the arcade game: how fast the answers fall, what a catch is worth, and the
// endless supply of statements. Kept apart from the Kaplay drawing code so they can be tested.

import type { StudyPack } from "@/shared/contract";
import { buildDeck, multiplier, type Card } from "./myth-or-fact";

/** Lives at the start of a game. */
export const LIVES = 3;

/**
 * Fall speed in pixels per second for a round. Starts slow enough to read the statement (about
 * 7 seconds to land) and speeds up each round to a cap. Relaxed mode stays slow throughout.
 */
export function fallSpeed(round: number, relaxed: boolean): number {
  if (relaxed) return 45;
  return Math.min(60 + 8 * round, 170);
}

/** Points for a right catch: 100, times the combo multiplier for this streak (it counts this catch). */
export const catchPoints = (streak: number) => 100 * multiplier(streak);

/**
 * Endless statements: deals through a shuffled deck of the whole lecture, then reshuffles,
 * avoiding the same statement twice in a row across the reshuffle.
 */
export function dealer(pack: StudyPack, random = Math.random): () => Card {
  const all = () => buildDeck(pack, Number.MAX_SAFE_INTEGER, random);
  let deck = all();
  let i = 0;
  let last: Card | null = null;
  return () => {
    if (i >= deck.length) {
      deck = all();
      i = 0;
      if (deck.length > 1 && deck[0].text === last?.text) [deck[0], deck[1]] = [deck[1], deck[0]];
    }
    last = deck[i++];
    return last;
  };
}
