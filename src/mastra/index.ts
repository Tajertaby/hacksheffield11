import { Mastra } from "@mastra/core/mastra";
import { cluelessAgent } from "./agents/clueless/agent";
import { graderAgent } from "./agents/grader/agent";
import { searchLectureTool } from "./tools/search-lecture";
import { ingestWorkflow } from "./workflows/ingest";
import { turnWorkflow } from "./workflows/turn";

export const mastra = new Mastra({
  agents: { clueless: cluelessAgent, grader: graderAgent },
  workflows: { ingest: ingestWorkflow, turn: turnWorkflow },
  tools: { search_lecture: searchLectureTool },
});
