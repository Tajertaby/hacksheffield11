// The home page: what Clueless is, how a session works, your saved lectures and the FAQ.

/** Introduce lecture practice and link students to their study packs. */
import { getImageProps } from "next/image";
import Link from "next/link";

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

function MarkedScript() {
  const { props: avatar } = getImageProps({ src: "/jess-flat.png", alt: "", width: 64, height: 64 });
  return (
    <figure className="study-example">
      <figcaption className="flex items-center gap-3 border-b border-rule pb-4">
        {/* getImageProps supplies optimized sources without a client component during route validation. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img {...avatar} alt="" className="size-12 rounded-full bg-violet-100 p-1" />
        <span>
          <span className="block text-sm text-zinc-600">Example feedback</span>
          <strong className="text-xl">Hash maps</strong>
        </span>
      </figcaption>
      <blockquote className="mt-6 text-xl leading-snug font-bold">
        “So a hash map <del className="pen-strike">keeps its keys in sorted order</del>, and that’s why lookups are
        fast?”
      </blockquote>
      <p className="mt-4 border-l-2 border-pen pl-3 font-hand text-xl text-pen">
        A hash function finds the bucket. The keys can be in any order.
      </p>
      <Link
        href="/current-lesson"
        className="mt-5 inline-flex min-h-11 items-center gap-2 font-bold underline decoration-rule underline-offset-4"
      >
        Open current lesson <span aria-hidden>→</span>
      </Link>
    </figure>
  );
}

/** Show how teaching works and surface lectures saved on this device. */
/**
 * Static content plus the saved-lectures list. The marked script at the top is the one deliberate
 * bit of motion.
 */
export default function Home() {
  return (
    <main className="page flex flex-col gap-12 sm:gap-16">
      <section className="study-hero">
        <div className="relative">
          <h1 className="max-w-[12ch] text-[clamp(2.65rem,5.3vw,4.7rem)] leading-[0.99] font-extrabold tracking-[-0.055em] text-ink">
            Teach the lecture to <span className="study-highlight">Clueless.</span>
          </h1>
          <p className="mt-5 max-w-[39ch] text-lg leading-relaxed text-zinc-700">
            Turn slides or a recording into a study pack. Explain it to your AI classmate, catch their mistakes and see
            what to revisit.
          </p>
          <Link href="/upload" className="btn btn-primary mt-6">
            Build a study pack <span aria-hidden>↗</span>
          </Link>
        </div>
        <MarkedScript />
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

      <section aria-labelledby="session-heading">
        <h2 id="session-heading" className="text-2xl font-extrabold tracking-tight text-ink">
          What happens in a session
        </h2>
        <ol className="mt-5 grid gap-3 sm:grid-cols-3">
          {SESSION.map((step, i) => (
            <li
              key={step.title}
              className="flex items-start gap-3 rounded-xl border border-rule bg-white p-5 sm:flex-col"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-violet-100 text-sm font-bold text-ink tabular-nums">
                {i + 1}
              </span>
              <div>
                <h3 className="font-bold text-ink">{step.title}</h3>
                <p className="mt-1 max-w-[34ch] text-zinc-600">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section
        aria-labelledby="faq-heading"
        className="grid items-start gap-4 border-t border-rule pt-8 md:grid-cols-[1fr_2fr] md:gap-12"
      >
        <h2 id="faq-heading" className="text-2xl font-extrabold tracking-tight text-ink">
          Questions students ask
        </h2>
        <div className="min-w-0">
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
