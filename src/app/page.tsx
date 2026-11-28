import Link from "next/link";
import { demoPack } from "@/shared/fixtures/demo-pack";
import SavedLectures from "@/components/offline/SavedLectures";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-6 p-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-4xl font-bold">Clueless</h1>
        <Link href="/sign-in" className="text-sm underline">
          Sign in / Account
        </Link>
      </div>
      <p className="text-lg text-zinc-600 dark:text-zinc-400">
        Your classmate missed the lecture. Explain it out loud, catch their mistakes, and find out what you actually
        understood.
      </p>
      <div className="flex gap-3">
        <Link
          href={`/teach/${demoPack.lectureId}`}
          className="rounded-lg bg-black px-5 py-3 font-medium text-white dark:bg-white dark:text-black"
        >
          Try the demo: {demoPack.title}
        </Link>
        <Link href="/upload" className="rounded-lg border px-5 py-3 font-medium">
          Upload a lecture
        </Link>
      </div>
      <div className="mt-4">
        <SavedLectures />
        <Link href="/progress" className="mt-4 inline-block text-sm underline">
          View demo learner progress
        </Link>
      </div>
    </main>
  );
}
