// Fact Catcher, the arcade game for one lecture.

import { Suspense } from "react";
import FactCatcher from "@/components/play/FactCatcher";

/** Browser tab title. */
export const metadata = { title: "Fact Catcher · Clueless" };

async function Catcher({ params }: { params: PageProps<"/play/[id]/catcher">["params"] }) {
  const { id } = await params;
  return <FactCatcher key={id} lectureId={id} />;
}

/** Reads the lecture id inside Suspense (needed for prerendering) and hands over to the game. */
export default function CatcherPage({ params }: PageProps<"/play/[id]/catcher">) {
  return (
    <Suspense fallback={<p className="p-8 text-center text-zinc-500">Loading lecture…</p>}>
      <Catcher params={params} />
    </Suspense>
  );
}
