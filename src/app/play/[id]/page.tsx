// Myth or Fact, the lightning-round game for one lecture.

import { Suspense } from "react";
import MythOrFact from "@/components/play/MythOrFact";

/** Browser tab title. */
export const metadata = { title: "Myth or Fact · Clueless" };

async function Play({ params }: { params: PageProps<"/play/[id]">["params"] }) {
  const { id } = await params;
  return <MythOrFact key={id} lectureId={id} />;
}

/** Reads the lecture id inside Suspense (needed for prerendering) and hands over to the game. */
export default function PlayPage({ params }: PageProps<"/play/[id]">) {
  return (
    <Suspense fallback={<p className="p-8 text-center text-zinc-500">Loading lecture…</p>}>
      <Play params={params} />
    </Suspense>
  );
}
