// The teaching screen for one lecture. The demo lecture is prerendered so it loads instantly and
// works offline.

/** Render the selected lecture by its personal study pack ID. */
import { Suspense } from "react";
import TeachSession from "@/components/teach/TeachSession";
async function Teach({ params }: { params: PageProps<"/teach/[id]">["params"] }) {
  const { id } = await params;
  return <TeachSession key={id} lectureId={id} />;
}

/** Stream the loading state until the requested lecture is available. */
/** Reads the lecture id and hands over to TeachSession. */
export default function TeachPage({ params }: PageProps<"/teach/[id]">) {
  return (
    <Suspense fallback={<p className="p-8 text-center text-zinc-500">Loading lecture…</p>}>
      <Teach params={params} />
    </Suspense>
  );
}
