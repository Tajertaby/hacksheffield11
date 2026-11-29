// Two weeks of a sample learner's history, so a new visitor can see what progress looks like before
// they've practised.

import { Suspense } from "react";
import { connection } from "next/server";
import { getDb } from "@/lib/db";

async function DemoProgress() {
  await connection();
  const db = getDb();
  const days = await Promise.all(
    Array.from({ length: 14 }, async (_, i) => {
      const sessionId = `seed-${14 - i}`;
      const session = await db.getSession(sessionId);
      if (session?.userId !== "demo-user") return null;
      const report = await db.getGapReport(sessionId);
      if (!report?.concepts.length) return null;
      return {
        date: session.createdAt,
        score: Math.round((report.concepts.reduce((sum, c) => sum + c.mastery, 0) * 100) / report.concepts.length),
      };
    }),
  );
  const scores = days.filter((day) => day !== null);
  if (!scores.length) return <p>The demo history will appear after the demo database is seeded.</p>;
  return (
    <ol className="card space-y-3 p-5" aria-label="Daily average concept mastery">
      {scores.map(({ date, score }) => (
        <li key={date} className="flex items-center gap-3">
          <time dateTime={date} className="w-16 text-sm">
            {new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(
              new Date(date),
            )}
          </time>
          <meter aria-label="Average mastery" min={0} max={100} value={score} className="h-4 flex-1 accent-ink" />
          <span className="w-12 text-right tabular-nums">{score}%</span>
        </li>
      ))}
    </ol>
  );
}

/** Browser tab title. */
export const metadata = { title: "Sample learner progress | Clueless" };

/** Daily average mastery for the seeded demo user. */
export default function SampleProgressPage() {
  return (
    <main className="page max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">Sample learner progress</h1>
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">
          Average concept mastery across two weeks of sample practice sessions.
        </p>
      </div>
      <Suspense fallback={<p className="text-zinc-500">Loading practice history…</p>}>
        <DemoProgress />
      </Suspense>
    </main>
  );
}
