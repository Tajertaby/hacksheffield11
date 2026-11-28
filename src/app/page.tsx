import Link from "next/link";
import { demoPack } from "@/shared/fixtures/demo-pack";
import SavedLectures from "@/components/offline/SavedLectures";

const SESSION = [
  {
    title: "Explain it out loud",
    body: "Pick a lecture and talk Clueless through each idea in your own words. Typing works too.",
  },
  {
    title: "Catch the mistake",
    body: "Clueless asks naive questions, and now and then states something wrong with complete confidence. Correct it.",
  },
  {
    title: "Read your marked script",
    body: "Every idea is marked against the lecture, with the exact minutes to rewatch for anything you missed.",
  },
];

/** The opening moment: Clueless's confident claim, struck through in red pen and corrected. */
function MarkedScript() {
  return (
    <figure className="ruled relative -mx-5 border-y border-rule pt-5 pr-5 pb-10 shadow-[0_12px_30px_-18px_rgb(27_42_74/0.35)] sm:mx-0 sm:rotate-[0.6deg] sm:border sm:pr-8">
      <figcaption className="mb-6 pl-[5.25rem] text-sm text-zinc-500">{demoPack.title}, question 1</figcaption>
      <div className="flex flex-col gap-8 text-[1.05rem] leading-8">
        <p className="relative pl-[5.25rem]">
          <span className="absolute top-0 left-0 w-[4rem] text-right text-sm font-semibold text-zinc-500">
            Clueless
          </span>
          So a hash map{" "}
          <span className="whitespace-nowrap">
            <span className="relative inline-block whitespace-nowrap">
              <del className="[text-decoration:none]">keeps its keys in sorted order</del>
              <svg
                aria-hidden
                viewBox="0 0 100 10"
                preserveAspectRatio="none"
                className="pointer-events-none absolute top-1/2 left-[-3%] h-3 w-[106%] -translate-y-1/2 overflow-visible"
              >
                <path
                  className="pen-stroke"
                  pathLength={1}
                  d="M1 5.5 C 25 4.5, 50 5.8, 75 4.8 S 95 5.2, 99 4.4"
                  fill="none"
                  stroke="var(--color-pen)"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
              <ins className="pen-note absolute -top-8 right-0 font-hand text-xl leading-none font-bold whitespace-nowrap text-pen no-underline">
                not sorted!
              </ins>
            </span>
            ,
          </span>{" "}
          and that&apos;s why lookups are fast?
        </p>
        <p className="relative pl-[5.25rem]">
          <span className="absolute top-0 left-0 w-[4rem] text-right text-sm font-semibold text-zinc-500">You</span>
          No. The hash function turns each key into a bucket number, so you jump straight to the right bucket. Nothing
          is sorted.
        </p>
      </div>
      <p className="pen-note absolute right-6 bottom-1 font-hand text-2xl font-bold text-pen" aria-hidden>
        ✓ caught it
      </p>
    </figure>
  );
}

export default function Home() {
  return (
    <main className="page flex flex-col gap-20 sm:gap-24">
      <section className="grid items-center gap-12 lg:grid-cols-2 lg:gap-14">
        <div className="flex flex-col gap-6">
          <h1 className="text-[2.6rem] leading-[1.05] font-extrabold tracking-[-0.02em] text-ink sm:text-6xl">
            Explain the lecture to someone who missed it.
          </h1>
          <p className="max-w-[34rem] text-lg text-zinc-600">
            Clueless is a classmate who skipped the lecture. Teach them out loud and they&apos;ll ask the questions
            you&apos;d rather not hear, then confidently get things wrong. If you can catch the mistake, you know it.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href={`/teach/${demoPack.lectureId}`} className="btn btn-primary">
              Teach the demo lecture
            </Link>
            <Link href="/upload" className="btn btn-secondary">
              Upload a lecture
            </Link>
          </div>
        </div>
        <MarkedScript />
      </section>

      <section aria-labelledby="session-heading">
        <h2 id="session-heading" className="text-2xl font-extrabold tracking-tight text-ink">
          What happens in a session
        </h2>
        <ol className="mt-6 grid border-t-2 border-ink sm:grid-cols-3">
          {SESSION.map((step, i) => (
            <li
              key={step.title}
              className="flex gap-4 border-b border-rule py-6 sm:flex-col sm:gap-2 sm:border-b-0 sm:py-5 sm:pr-8 sm:[&:not(:first-child)]:border-l sm:[&:not(:first-child)]:pl-6"
            >
              <span className="text-3xl leading-none font-extrabold text-zinc-300 tabular-nums">{i + 1}</span>
              <div>
                <h3 className="font-bold text-ink">{step.title}</h3>
                <p className="mt-1 max-w-[34ch] text-zinc-600">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-ink">Your lectures</h2>
          <p className="mt-2 max-w-[38ch] text-zinc-600">
            Lectures saved on this device keep working with no signal. Clueless marks you on your phone instead.
          </p>
          <Link
            href="/progress"
            className="mt-4 inline-block font-semibold text-ink underline decoration-rule decoration-2 underline-offset-4 hover:decoration-ink"
          >
            See two weeks of one learner&apos;s progress
          </Link>
        </div>
        <SavedLectures />
      </section>
    </main>
  );
}
