// search_lecture: the Librarian's tool. Finds the transcript segments (with timestamps) that back
// up a claim, so replies and reports can cite "rewatch 12:40–14:05".
// For the turn's latency budget, call searchLecture() directly from code; give this tool to an
// agent only where an extra LLM tool-call round trip is acceptable.
import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { searchLecture } from "./lecture-search";

export const searchLectureTool = createTool({
  id: "search_lecture",
  description:
    "Search the lecture transcript. Returns the best-matching segments with start/end timestamps in seconds, for grounding and citations.",
  inputSchema: z.object({
    lectureId: z.string(),
    query: z.string().describe("Keywords or a claim to look up, e.g. 'rehash every entry on resize'"),
    conceptId: z.string().optional().describe("Only search within this concept's part of the lecture"),
    limit: z.number().int().min(1).max(10).optional().describe("Max segments to return (default 3)"),
  }),
  outputSchema: z.object({
    segments: z.array(
      z.object({
        start: z.number(),
        end: z.number(),
        text: z.string(),
        conceptId: z.string().nullable(),
        score: z.number(),
      }),
    ),
  }),
  execute: async ({ lectureId, query, conceptId, limit }) => {
    const pack = await getDb().getStudyPack(lectureId);
    if (!pack) throw new Error(`Unknown lecture ${lectureId}`);
    return { segments: searchLecture(pack, query, { conceptId, limit }) };
  },
});
