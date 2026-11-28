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

const FAQ: { q: string; a: React.ReactNode }[] = [
  {
    q: "Do I need an account?",
    a: "No. You can teach, see your report and ask questions straight away. An account saves your practice history and chats so you can come back to them on any device.",
  },
  {
    q: "How does Clueless know whether my explanation is right?",
    a: "Each lecture is turned into a study pack: its main ideas and the key facts for each one. Clueless marks what you say against those facts, so the report shows exactly which facts you covered and which you missed.",
  },
  {
    q: "What is a planted mistake?",
    a: "Now and then Clueless says something wrong with total confidence, like a classmate who half-listened. If you notice and correct it, that counts in your favour. If you agree with it, the report flags that idea as one to revisit.",
  },
  {
    q: "What can I upload?",
    a: "Lecture slides as a PDF, a recording (MP3, M4A, WAV or MP4), or both, up to 19 MB in total. Export PowerPoint or Keynote slides as a PDF first.",
  },
  {
    q: "My microphone isn't working. What can I do?",
    a: "Allow microphone access when your browser asks, and check no other app is using it. Most up-to-date browsers support speaking answers. If it still won't work, choose Type instead: you're marked exactly the same way.",
  },
  {
    q: "Does it work without internet?",
    a: "Yes, for lectures saved on your device. With no signal, Clueless marks you on your phone with a simpler keyword check, and you can teach the lecture again online later for full marking.",
  },
  {
    q: "Who can see my practice and chats?",
    a: "Signed in, your practice and chats are saved to your account, and only you can open them. Signed out, your practice isn't saved: it's kept for a few hours so you can read your report, then it's gone. Ask AI chats are kept for this browser.",
  },
  {
    q: "Can I trust the answers in Ask AI?",
    a: "Mostly, but AI can be wrong. Check anything important against your lecture notes, and use Ask AI to understand ideas rather than to write coursework for you.",
  },
  {
    q: "Something isn't working. How do I tell you?",
    a: (
      <>
        Use the{" "}
        <Link href="/contact?from=%2F" className="font-semibold text-ink underline underline-offset-2">
          contact form
        </Link>
        . Tell us what you clicked and what happened, and we&apos;ll look into it.
      </>
    ),
  },
];

/** The opening moment: Clueless's confident claim, struck through in red pen and corrected. */
function MarkedScript() {
  return (
    <figure className="ruled relative -mx-5 border-y border-rule pt-5 pr-5 pb-10 shadow-[0_12px_30px_-18px_rgb(27_42_74/0.35)] sm:mx-0 sm:rotate-[0.6deg] sm:border sm:pr-8">
      <figcaption className="mb-9 pl-[5.25rem] text-sm text-zinc-500">{demoPack.title}, question 1</figcaption>
      <div className="flex flex-col gap-8 text-[1.05rem] leading-8">
        <p className="relative pl-[5.25rem]">
          <span className="absolute top-0 left-0 w-[4rem] text-right text-sm font-semibold text-zinc-500">
            Clueless
          </span>
          So a hash map{" "}
          {/* A background stroke (not an SVG) so the strike follows the text when it wraps on small phones. */}
          <del className="pen-strike">keeps its keys in sorted order</del>,{" "}
          <ins className="pen-note absolute -top-7 right-0 font-hand text-xl leading-none font-bold whitespace-nowrap text-pen no-underline">
            not sorted!
          </ins>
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
            href="/progress/sample"
            className="mt-2 inline-flex min-h-11 items-center font-semibold text-ink underline decoration-rule decoration-2 underline-offset-4 hover:decoration-ink"
          >
            See two weeks of one learner&apos;s progress
          </Link>
        </div>
        <SavedLectures />
      </section>

      <section aria-labelledby="faq-heading" className="max-w-3xl">
        <h2 id="faq-heading" className="text-2xl font-extrabold tracking-tight text-ink">
          Questions students ask
        </h2>
        <div className="mt-6 border-t-2 border-ink">
          {FAQ.map((item) => (
            <details key={item.q} className="group border-b border-rule">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 font-bold text-ink [&::-webkit-details-marker]:hidden">
                {item.q}
                <span
                  aria-hidden
                  className="shrink-0 text-2xl leading-none font-normal text-zinc-400 transition-transform group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="max-w-[65ch] pb-5 text-zinc-600">{item.a}</p>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}
