import Link from "next/link";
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
    <ol className="space-y-2" aria-label="Daily average concept mastery">
      {scores.map(({ date, score }) => (
        <li key={date} className="flex items-center gap-3">
          <time dateTime={date} className="w-16 text-sm">
            {new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(
              new Date(date),
            )}
          </time>
          <meter aria-label="Average mastery" min={0} max={100} value={score} className="h-5 flex-1" />
          <span className="w-12 text-right tabular-nums">{score}%</span>
        </li>
      ))}
    </ol>
  );
}

export default function ProgressPage() {
  return (
    <main className="mx-auto w-full max-w-xl space-y-5 p-6">
      <Link href="/" className="underline">
        ← Home
      </Link>
      <h1 className="text-2xl font-bold">Demo learner progress</h1>
      <p>Average concept mastery across two weeks of sample practice sessions.</p>
      <Suspense fallback={<p>Loading practice history…</p>}>
        <DemoProgress />
      </Suspense>
    </main>
  );
}
