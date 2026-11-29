// The public page behind a shared result link. It shows only what's in the link (see lib/share.ts)
// and invites the visitor to try Clueless themselves.

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { decodeResult, resultLine } from "@/lib/share";

/** Title and description for the link preview, built from the shared numbers. */
export async function generateMetadata({ params }: PageProps<"/share/[code]">): Promise<Metadata> {
  const result = decodeResult((await params).code);
  if (!result) return { title: "Clueless" };
  const title = `I taught "${result.title}" to Clueless`;
  return {
    title: `${title} · Clueless`,
    description: `${resultLine(result)}. Can you catch its mistakes?`,
    openGraph: { title, description: `${resultLine(result)}. Can you catch its mistakes?` },
    twitter: { title, description: `${resultLine(result)}. Can you catch its mistakes?` },
  };
}

/**
 * Reading the link's code is request-time work, so it sits inside Suspense: the page shell still
 * prerenders (Cache Components), and the metadata above is allowed to wait for the code too.
 */
export default function SharePage({ params }: PageProps<"/share/[code]">) {
  return (
    <Suspense fallback={<p className="p-8 text-center text-zinc-500">Loading the result…</p>}>
      <SharedCard params={params} />
    </Suspense>
  );
}

/** The result card, then a call to try it. */
async function SharedCard({ params }: { params: PageProps<"/share/[code]">["params"] }) {
  const result = decodeResult((await params).code);
  if (!result) notFound();
  return (
    <main className="page flex max-w-xl flex-col items-start gap-5">
      <p className="text-sm font-semibold tracking-wide text-zinc-500 uppercase">A shared result</p>
      <h1 className="text-3xl font-extrabold tracking-tight">
        Someone taught <span className="text-tick">{result.title}</span> to Clueless
      </h1>
      <section className="grid w-full grid-cols-2 gap-3" aria-label="Their result">
        <div className="card p-5">
          <p className="text-sm text-zinc-500">Mistakes caught</p>
          <p className="text-3xl font-bold">
            {result.caught}
            <span className="text-lg text-zinc-400"> / {result.planted}</span>
          </p>
        </div>
        <div className="card p-5">
          <p className="text-sm text-zinc-500">Understanding</p>
          <p className="text-3xl font-bold">{result.score}%</p>
        </div>
      </section>
      <p className="text-zinc-600 dark:text-zinc-400">
        Clueless is a classmate who missed the lecture. You explain it, and now and then it says something wrong with
        total confidence to see if you notice. Think you&apos;d catch more?
      </p>
      <Link href="/" className="btn btn-primary min-h-11">
        Try Clueless
      </Link>
    </main>
  );
}
