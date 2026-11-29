/** Personal practice progress and optional social comparisons. */
import Link from "next/link";
import LiveProgress from "@/components/progress/LiveProgress";

/** Identify the personal progress page. */
export const metadata = { title: "Your progress | Clueless" };

/** Detailed lecture progress; the friends leaderboard has its own page. */
export default function ProgressPage() {
  return (
    <main className="page max-w-3xl">
      <h1 className="text-3xl font-extrabold tracking-tight">Your progress</h1>
      <p className="mt-2 mb-6 max-w-[60ch] text-zinc-600">
        How well you understand each idea, from what you&apos;ve explained to Clueless so far.
      </p>
      <p className="mb-6">
        <Link
          href="/leaderboards"
          className="inline-flex min-h-11 items-center font-semibold text-ink underline decoration-rule decoration-2 underline-offset-4 hover:decoration-ink"
        >
          See how you compare with your friends
        </Link>
      </p>
      <LiveProgress />
    </main>
  );
}
