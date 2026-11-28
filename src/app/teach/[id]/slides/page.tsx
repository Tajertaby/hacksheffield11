import { Suspense } from "react";
import SlidesPage from "@/components/teach/SlidesPage";

async function LectureSlides({ params }: { params: PageProps<"/teach/[id]/slides">["params"] }) {
  const { id } = await params;
  return <SlidesPage lectureId={id} />;
}

export default function LectureSlidesRoute({ params }: PageProps<"/teach/[id]/slides">) {
  return (
    <Suspense fallback={<p className="p-8 text-center text-zinc-500">Loading slides…</p>}>
      <LectureSlides params={params} />
    </Suspense>
  );
}
