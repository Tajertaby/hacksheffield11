// Tree growth rules shared by the tree on the leaderboards page and the "your tree grew" pop-up, so
// both agree on when the tree is fully grown and when something new appears.

/** Points at which the tree is fully grown. */
export const FULL_TREE = 500;
/** After that, something new appears in the meadow every FEATURE_STEP points. */
export const FEATURE_STEP = 100;

/** Sent by the teach page when a session ends; the pop-up and the streak badge listen for it. */
export const PRACTICE_DONE_EVENT = "clueless:practice-done";

/** Tell the page a session just ended, so the tree and streak are checked. `speak` allows the voice. */
export function practiceDone(options: { speak: boolean }) {
  window.dispatchEvent(new CustomEvent(PRACTICE_DONE_EVENT, { detail: options }));
}

/** What to show and say when points go from `from` to `to`, or null when the tree didn't grow. */
export function growthMessage(from: number, to: number): { text: string; spoken: string } | null {
  if (to <= from) return null;
  const gained = to - from;
  if (from < FULL_TREE && to >= FULL_TREE) {
    return { text: `+${gained} points. Your tree is fully grown!`, spoken: "Your tree is fully grown. Amazing work!" };
  }
  if (to < FULL_TREE) {
    return {
      text: `+${gained} points. Your tree grew! ${FULL_TREE - to} more until it's fully grown.`,
      spoken: "Nice one, your tree just grew.",
    };
  }
  const step = (p: number) => Math.floor((p - FULL_TREE) / FEATURE_STEP);
  if (step(to) > step(from)) {
    return {
      text: `+${gained} points. Something new appeared next to your tree!`,
      spoken: "Something new just appeared next to your tree.",
    };
  }
  const nextAt = FULL_TREE + (step(to) + 1) * FEATURE_STEP;
  return {
    text: `+${gained} points. Something new appears at ${nextAt}.`,
    spoken: "Nice one, your tree just grew.",
  };
}
