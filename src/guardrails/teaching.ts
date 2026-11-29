// Output guard for the teaching loop.

import type { TurnResponse } from "@/shared/contract";

/**
 * True if Clueless's reply states a key fact the student hasn't covered. Clueless must never give
 * the answer away.
 */
export function leaksMissingFact(reply: string, grade: TurnResponse["grade"]): boolean {
  const normalize = (text: string) =>
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  const spoken = " " + normalize(reply) + " ";
  return grade.factStatuses.some(
    ({ fact, status }) => status !== "covered" && spoken.includes(" " + normalize(fact) + " "),
  );
}
