import { beforeEach, describe, expect, it, vi } from "vitest";
import { demoPack } from "@/shared/fixtures/demo-pack";
import { chunkTranscript, searchLecture, stem, toSentences, tokenize } from "./lecture-search";
import { searchLectureTool } from "./search-lecture";

const top = (query: string, opts?: Parameters<typeof searchLecture>[2]) => searchLecture(demoPack, query, opts)[0];
/** The passage covers this moment of the lecture (seconds). */
const covers = (t: number) => (h: { start: number; end: number }) => h.start <= t && t < h.end;

describe("stem / tokenize", () => {
  it("maps word forms together", () => {
    for (const group of [
      ["resize", "resizes", "resizing"],
      ["rehash", "rehashed", "rehashing"],
      ["entry", "entries"],
      ["double", "doubling"],
      ["collide", "collides", "colliding"],
    ]) {
      expect(new Set(group.map(stem)).size).toBe(1);
    }
    expect(stem("class")).toBe("class");
  });
  it("drops stopwords, punctuation and single letters but keeps numbers", () => {
    expect(tokenize("What is the O(1) load-factor, 0.75?")).toEqual(["1", "load", "factor", "0", "75"]);
  });
});

describe("toSentences / chunkTranscript", () => {
  const seg = { start: 100, end: 130, text: "Short one. This second sentence is twice as long. Load is 0.75 here!" };

  it("splits segments into sentences, sharing the segment's time by length", () => {
    const s = toSentences([seg]);
    expect(s.map((x) => x.text)).toEqual([
      "Short one.",
      "This second sentence is twice as long.",
      "Load is 0.75 here!",
    ]);
    expect(s[0].start).toBe(100);
    expect(s.at(-1)!.end).toBe(130);
    expect(s[1].end - s[1].start).toBeGreaterThan(s[0].end - s[0].start);
  });

  it("makes overlapping 3-sentence passages, one per starting sentence", () => {
    const passages = chunkTranscript(demoPack.transcript);
    const sentences = toSentences(demoPack.transcript);
    expect(passages).toHaveLength(sentences.length - 2);
    expect(passages[1].text.startsWith(sentences[1].text)).toBe(true);
    expect(passages[0].end).toBeGreaterThan(passages[1].start);
    expect(chunkTranscript([seg])).toHaveLength(1);
    expect(chunkTranscript([])).toEqual([]);
  });
});

describe("searchLecture", () => {
  it("finds the passage that backs up a claim, with its timestamps and concept", () => {
    const rehash = top("every entry gets rehashed when it resizes");
    expect(covers(1330)(rehash)).toBe(true);
    expect(rehash.conceptId).toBe("resizing");

    const probing = top("linear probing next free slot");
    expect(covers(780)(probing)).toBe(true);
    expect(probing.conceptId).toBe("collisions");

    const deterministic = top("hash function deterministic same key");
    expect(covers(200)(deterministic)).toBe(true);
    expect(deterministic.conceptId).toBe("hashing");
  });

  it("returns distinct passages, best first, within the limit", () => {
    const hits = searchLecture(demoPack, "load factor collisions buckets", { limit: 3 });
    expect(hits).toHaveLength(3);
    expect(hits[0].score).toBeGreaterThanOrEqual(hits[1].score);
    for (let i = 0; i < hits.length; i++) {
      for (let j = i + 1; j < hits.length; j++) {
        const o = Math.min(hits[i].end, hits[j].end) - Math.max(hits[i].start, hits[j].start);
        const shorter = Math.min(hits[i].end - hits[i].start, hits[j].end - hits[j].start);
        expect(o).toBeLessThanOrEqual(0.5 * shorter);
      }
    }
  });

  it("can be scoped to one concept's part of the lecture", () => {
    const all = searchLecture(demoPack, "buckets", { limit: 10 });
    const scoped = searchLecture(demoPack, "buckets", { conceptId: "resizing", limit: 10 });
    expect(new Set(all.map((h) => h.conceptId)).size).toBeGreaterThan(1);
    expect(scoped.length).toBeGreaterThan(0);
    expect(scoped.every((h) => h.conceptId === "resizing")).toBe(true);
  });

  it("searches everything when the concept id is unknown", () => {
    expect(covers(780)(top("linear probing", { conceptId: "nope" }))).toBe(true);
  });

  it("returns nothing for empty, stopword-only or unrelated queries", () => {
    expect(searchLecture(demoPack, "")).toEqual([]);
    expect(searchLecture(demoPack, "what is it and how")).toEqual([]);
    expect(searchLecture(demoPack, "photosynthesis chlorophyll")).toEqual([]);
    expect(searchLecture({ ...demoPack, transcript: [] }, "hash")).toEqual([]);
  });
});

describe("search_lecture tool", () => {
  beforeEach(() => {
    delete process.env.DATABASE_URL;
    delete (globalThis as { __cluelessDb?: unknown }).__cluelessDb;
    vi.spyOn(console, "log").mockImplementation(() => {});
  });

  it("searches a stored lecture by id", async () => {
    const out = (await searchLectureTool.execute!(
      { lectureId: demoPack.lectureId, query: "separate chaining list", limit: 1 },
      {} as never,
    )) as { segments: { start: number; end: number; conceptId: string | null }[] };
    expect(out.segments).toHaveLength(1);
    expect(covers(600)(out.segments[0])).toBe(true);
    expect(out.segments[0].conceptId).toBe("collisions");
  });

  it("errors on an unknown lecture", async () => {
    await expect(searchLectureTool.execute!({ lectureId: "nope", query: "hash" }, {} as never)).rejects.toThrow(
      /Unknown lecture/,
    );
  });
});
