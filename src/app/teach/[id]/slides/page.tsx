// The lecture's slides on their own page, for phones where they can't sit beside the conversation.

import { Suspense } from "react";
import SlidesPage from "@/components/teach/SlidesPage";

async function LectureSlides({ params }: { params: PageProps<"/teach/[id]/slides">["params"] }) {
  const { id } = await params;
  return <SlidesPage lectureId={id} />;
}

/** Reads the lecture id and shows the saved slides. */
export default function LectureSlidesRoute({ params }: PageProps<"/teach/[id]/slides">) {
  return (
    <Suspense fallback={<p className="p-8 text-center text-zinc-500">Loading slides…</p>}>
      <LectureSlides params={params} />
    </Suspense>
  );
}
