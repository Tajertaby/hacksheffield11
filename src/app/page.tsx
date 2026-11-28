import Link from "next/link";
import { demoPack } from "@/shared/fixtures/demo-pack";
import SavedLectures from "@/components/offline/SavedLectures";

const STEPS = [
  {
    title: "Explain it out loud",
    body: "Clueless missed the lecture. Talk them through each idea in your own words, by voice or by typing.",
  },
  {
    title: "Catch the planted mistake",
    body: "Every so often Clueless says something wrong with total confidence. Spot it and correct it.",
  },
  {
    title: "Get your gap report",
    body: "See which concepts you really understand, and jump straight to the part of the lecture to rewatch.",
  },
];

const PROMISES = [
  { title: "Works offline", body: "Saved lectures run on your device, even with no signal." },
  { title: "Pocket mode", body: "Screen off, voice only. Revise on a walk." },
  { title: "Your data", body: "No account needed. Sign in only if you want history across devices." },
];

export default function Home() {
  return (
    <main className="page flex flex-col gap-16">
      <section className="grid items-center gap-10 lg:grid-cols-[1.2fr_1fr]">
        <div className="flex flex-col gap-6">
          <p className="eyebrow">Learn by teaching</p>
          <h1 className="text-4xl font-bold tracking-tight text-balance sm:text-5xl">
            Teach it back. Find out what you really understood.
          </h1>
          <p className="max-w-xl text-lg text-zinc-600 dark:text-zinc-400">
            Clueless is an AI classmate who missed the lecture. Explain it to them, catch their confident mistakes, and
            get an honest report on your gaps before the exam does.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href={`/teach/${demoPack.lectureId}`} className="btn btn-primary">
              Try the demo lecture
            </Link>
            <Link href="/upload" className="btn btn-secondary">
              Upload your lecture
            </Link>
          </div>
        </div>
        <div className="card flex flex-col gap-3 p-5" aria-label="Example conversation">
          <p className="text-xs font-semibold text-zinc-500">Example · {demoPack.title}</p>
          <p className="max-w-[85%] self-start rounded-2xl rounded-tl-sm bg-zinc-100 px-4 py-2.5 text-sm dark:bg-zinc-800">
            So a hash map keeps the keys in sorted order, and that&apos;s why lookups are fast?
          </p>
          <p className="max-w-[85%] self-end rounded-2xl rounded-tr-sm bg-indigo-600 px-4 py-2.5 text-sm text-white">
            No, they aren&apos;t sorted. The hash function turns the key straight into a bucket index.
          </p>
          <p className="self-start rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
            ✓ Mistake caught
          </p>
        </div>
      </section>

      <section aria-labelledby="how-heading" className="flex flex-col gap-6">
        <h2 id="how-heading" className="text-2xl font-bold tracking-tight">
          How it works
        </h2>
        <ol className="grid gap-4 sm:grid-cols-3">
          {STEPS.map((step, i) => (
            <li key={step.title} className="card flex flex-col gap-2 p-5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-50 text-sm font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                {i + 1}
              </span>
              <h3 className="font-semibold">{step.title}</h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-8 lg:grid-cols-[1.2fr_1fr]">
        <div className="flex flex-col gap-4">
          <SavedLectures />
          <Link href="/progress" className="text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400">
            See how a learner improves over two weeks →
          </Link>
        </div>
        <ul className="flex flex-col gap-3" aria-label="Built for revising anywhere">
          {PROMISES.map((p) => (
            <li key={p.title} className="flex gap-3">
              <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-500" />
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                <strong className="text-zinc-900 dark:text-zinc-100">{p.title}.</strong> {p.body}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
