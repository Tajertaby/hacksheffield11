import LiveProgress from "@/components/progress/LiveProgress";

export const metadata = { title: "Your progress | Clueless" };

export default function ProgressPage() {
  return (
    <main className="page max-w-3xl">
      <h1 className="text-3xl font-extrabold tracking-tight">Your progress</h1>
      <p className="mt-2 mb-6 max-w-[60ch] text-zinc-600">
        How well you understand each idea, from what you&apos;ve explained to Clueless so far.
      </p>
      <LiveProgress />
    </main>
  );
}
