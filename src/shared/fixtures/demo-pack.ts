// The built-in demo lecture, How Hash Maps Work. It ships with the app, so the demo works with no
// database, no keys and no upload.

import type { StudyPack } from "../contract";

/** The demo lecture's id. */
export const DEMO_LECTURE_ID = "demo-hash-maps";

/** The demo study pack. */
export const demoPack: StudyPack = {
  lectureId: DEMO_LECTURE_ID,
  title: "How Hash Maps Work",
  durationSec: 1500,
  createdAt: "2026-11-28T00:00:00.000Z",
  transcript: [
    {
      start: 0,
      end: 45,
      text: "Today we're looking at hash maps, the data structure behind dictionaries in Python and objects in JavaScript.",
    },
    {
      start: 45,
      end: 160,
      text: "A hash function takes a key and turns it into an integer. We take that integer modulo the number of buckets to get an index into an array.",
    },
    {
      start: 160,
      end: 300,
      text: "The hash function must be deterministic: the same key always gives the same hash, otherwise you could never find your value again.",
    },
    {
      start: 300,
      end: 420,
      text: "Because of this, lookup, insert and delete are O(1) on average. We jump straight to the right bucket instead of scanning.",
    },
    {
      start: 420,
      end: 560,
      text: "But different keys can land in the same bucket. That's a collision, and collisions are unavoidable when there are more possible keys than buckets.",
    },
    {
      start: 560,
      end: 760,
      text: "One fix is separate chaining: every bucket holds a small list, and colliding entries are appended to that list.",
    },
    {
      start: 760,
      end: 880,
      text: "Another fix is open addressing, such as linear probing: if the bucket is taken, try the next one until you find a free slot.",
    },
    {
      start: 880,
      end: 1000,
      text: "In the worst case, if everything collides, lookups degrade to O(n) because you're scanning one long chain.",
    },
    {
      start: 1000,
      end: 1150,
      text: "The load factor is the number of entries divided by the number of buckets. As it grows, collisions get more frequent.",
    },
    {
      start: 1150,
      end: 1320,
      text: "When the load factor passes a threshold, often 0.75, the table resizes, usually doubling the number of buckets.",
    },
    {
      start: 1320,
      end: 1500,
      text: "Resizing means rehashing every entry into the new array, since each index depends on the bucket count. That single resize is O(n), but amortised insert is still O(1).",
    },
  ],
  concepts: [
    {
      id: "hashing",
      name: "Hash functions and buckets",
      summary:
        "A hash function maps a key to an integer, which is reduced modulo the bucket count to pick an array index, giving O(1) average access.",
      keyFacts: [
        "A hash function turns a key into an integer",
        "The index is the hash modulo the number of buckets",
        "The hash function must be deterministic (same key, same hash)",
        "Lookup, insert and delete are O(1) on average",
      ],
      misconceptions: [
        "Hash maps keep keys in sorted order, so that's why lookup is fast",
        "The hash function picks a random bucket each time to spread things out",
      ],
      naiveQuestions: [
        "Wait, how does it know where to put the key in the first place?",
        "So why is that faster than just going through a list?",
        "What happens if I look up the same key twice, does it end up in the same place?",
      ],
      tStart: 45,
      tEnd: 420,
    },
    {
      id: "collisions",
      name: "Collisions and how to handle them",
      summary:
        "Different keys can map to the same bucket; separate chaining stores a list per bucket, open addressing probes for another free slot. Worst case is O(n).",
      keyFacts: [
        "A collision is when two different keys map to the same bucket",
        "Collisions are unavoidable when there are more possible keys than buckets",
        "Separate chaining stores a list of entries in each bucket",
        "Open addressing (e.g. linear probing) looks for the next free slot",
        "Worst case lookup is O(n) when everything collides",
      ],
      misconceptions: [
        "A good hash function means you never get collisions at all",
        "When two keys collide, the new one just overwrites the old one",
      ],
      naiveQuestions: [
        "Hang on, what if two keys want the same spot?",
        "Does the second one just get thrown away then?",
        "Is it still fast if lots of things end up in the same bucket?",
      ],
      tStart: 420,
      tEnd: 1000,
    },
    {
      id: "resizing",
      name: "Load factor and resizing",
      summary:
        "Load factor = entries / buckets. Past a threshold (often 0.75) the table doubles and rehashes every entry; a single resize is O(n) but amortised insert stays O(1).",
      keyFacts: [
        "Load factor is the number of entries divided by the number of buckets",
        "A higher load factor means more collisions",
        "When the load factor passes a threshold (often 0.75) the table resizes, usually doubling",
        "Every entry must be rehashed because the index depends on the bucket count",
        "A resize is O(n) but amortised insert is still O(1)",
      ],
      misconceptions: [
        "When it resizes you can just copy the entries over to the same positions",
        "Resizing makes every insert O(n), so hash maps are slow in practice",
      ],
      naiveQuestions: [
        "Does the table just get full at some point and stop working?",
        "How does it decide when it's too full?",
        "When it gets bigger, does everything stay where it was?",
      ],
      tStart: 1000,
      tEnd: 1500,
    },
  ],
};
