// Everyday analogies for the demo lecture's ideas, built from a student's interest.

const objects: Record<string, string> = {
  football: "football shirts",
  music: "records",
  cooking: "spice jars",
  gaming: "game pieces",
  art: "paint tubes",
  science: "sample bottles",
};
/**
 * An analogy for hashing, collisions or resizing in the student's world, or null for other topics.
 */
export function storageExample(interest: string, concept: string): string | null {
  const items = objects[interest];
  if (!items) return null;
  if (/hash function|hashing|hash map/i.test(concept))
    return `Imagine labelling drawers for ${items} so you can find the same item again tomorrow.`;
  if (/collision/i.test(concept)) return `Imagine two different ${items} both assigned to the same locker.`;
  if (/load factor|resizing/i.test(concept))
    return `Imagine moving ${items} from a crowded set of lockers into a larger one.`;
  return null;
}
