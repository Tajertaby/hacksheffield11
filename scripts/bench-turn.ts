// Benchmark the Clueless grading/reply LLM call. Compares the Mastra agent with a direct
// AI SDK call, and the verbose schema (facts echoed back) with a compact one (statuses by index).
// Usage: npx tsx scripts/bench-turn.ts [runsPerVariant=3] [variantFilter]  (uses GEMINI_MODEL)
import "./env";
import { generateObject } from "ai";
import { z } from "zod";
import { cluelessAgent, CLUELESS_INSTRUCTIONS } from "@/mastra/agents/clueless/agent";
import { demoPack } from "@/shared/fixtures/demo-pack";
import { fastGoogleOptions, geminiModel, GEMINI_MODEL_ID } from "@/shared/gemini";

const runs = Number(process.argv[2] ?? 3);
const concept = demoPack.concepts[1];
const prompt = [
  `LECTURE: ${demoPack.title}`,
  `CURRENT TOPIC: ${concept.name}`,
  `KEY FACTS:`,
  ...concept.keyFacts.map((f, i) => `${i + 1}. ${f}`),
  `PENDING PLANTED MISTAKE: none`,
  `MISCONCEPTION TO PLANT if asked: "${concept.misconceptions[0]}"`,
  `NEXT TOPIC: ${demoPack.concepts[2].name}`,
  ``,
  `CONVERSATION SO FAR ON THIS TOPIC (only Classmate lines count for grading):`,
  `You: Ahh, that makes sense now. So what's the deal with collisions?`,
  `Classmate: Sometimes two different keys end up in the same bucket, that's a collision.`,
  `You: Hang on, what if two keys want the same spot?`,
  `Classmate (just now): With separate chaining each bucket keeps a list, and you can't avoid collisions because there are more keys than buckets.`,
  ``,
  `Write replies for: naive_question, planted_mistake, understood.`,
].join("\n");

const replies = z.object({ naiveQuestion: z.string(), plantedMistake: z.string(), understood: z.string() });
const verbose = z.object({
  factStatuses: z.array(z.object({ fact: z.string(), status: z.enum(["covered", "missing", "wrong"]) })),
  caughtMistake: z.boolean().nullable(),
  replies,
});
const compact = z.object({
  statuses: z.array(z.enum(["covered", "missing", "wrong"])).describe("one per key fact, same order"),
  replies,
});

type Variant = { name: string; run: () => Promise<{ outTokens?: number }> };
const variants: Variant[] = [
  {
    name: "mastra agent + verbose schema (current)",
    run: async () => {
      const r = await cluelessAgent.generate(prompt, {
        structuredOutput: { schema: verbose },
        modelSettings: { temperature: 0.4 },
        providerOptions: fastGoogleOptions,
      });
      return { outTokens: r.usage?.outputTokens };
    },
  },
  {
    name: "mastra agent + compact schema",
    run: async () => {
      const r = await cluelessAgent.generate(prompt, {
        structuredOutput: { schema: compact },
        modelSettings: { temperature: 0.4 },
        providerOptions: fastGoogleOptions,
      });
      return { outTokens: r.usage?.outputTokens };
    },
  },
  {
    name: "direct AI SDK + verbose schema",
    run: async () => {
      const r = await generateObject({
        model: geminiModel,
        system: CLUELESS_INSTRUCTIONS,
        prompt,
        schema: verbose,
        temperature: 0.4,
        providerOptions: fastGoogleOptions,
        maxRetries: 0,
      });
      return { outTokens: r.usage?.outputTokens };
    },
  },
  {
    name: "direct AI SDK + compact schema",
    run: async () => {
      const r = await generateObject({
        model: geminiModel,
        system: CLUELESS_INSTRUCTIONS,
        prompt,
        schema: compact,
        temperature: 0.4,
        providerOptions: fastGoogleOptions,
        maxRetries: 0,
      });
      return { outTokens: r.usage?.outputTokens };
    },
  },
];

async function main() {
  // Optional 2nd arg: only run variants whose name contains it, e.g. "direct AI SDK + compact".
  const only = process.argv[3];
  if (only) variants.splice(0, variants.length, ...variants.filter((v) => v.name.includes(only)));
  console.log(`model ${GEMINI_MODEL_ID}, ${runs} runs per variant (interleaved)\n`);
  const results = new Map<string, { ms: number[]; tok: number[]; errors: number }>(
    variants.map((v) => [v.name, { ms: [], tok: [], errors: 0 }]),
  );
  for (let i = 0; i < runs; i++) {
    for (const v of variants) {
      const r = results.get(v.name)!;
      const t = performance.now();
      try {
        const { outTokens } = await v.run();
        r.ms.push(performance.now() - t);
        if (outTokens) r.tok.push(outTokens);
      } catch (err) {
        r.errors++;
        console.log(`  ${v.name}: error ${(err as Error).message.split("\n")[0].slice(0, 120)}`);
      }
    }
  }
  const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : NaN);
  for (const v of variants) {
    const r = results.get(v.name)!;
    console.log(
      `${v.name.padEnd(42)} median ${Math.round(median(r.ms))}ms  [${r.ms.map((m) => Math.round(m)).join(", ")}]  out≈${median(r.tok)} tok${r.errors ? `  errors ${r.errors}` : ""}`,
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
