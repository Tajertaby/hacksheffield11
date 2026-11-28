// Mastra registry: the Clueless agent and the ingest workflow.
import { Mastra } from "@mastra/core/mastra";
import { cluelessAgent } from "./agents/clueless/agent";
import { ingestWorkflow } from "./workflows/ingest";

export const mastra = new Mastra({
  agents: { clueless: cluelessAgent },
  workflows: { ingest: ingestWorkflow },
});
