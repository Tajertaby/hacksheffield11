import { Suspense } from "react";
import TeachSession from "@/components/teach/TeachSession";
import { DEMO_LECTURE_ID } from "@/shared/fixtures/demo-pack";

// Prerender the demo lecture so it loads instantly (and from cache when offline).
export function generateStaticParams() {
  return [{ id: DEMO_LECTURE_ID }];
}

async function Teach({ params }: { params: PageProps<"/teach/[id]">["params"] }) {
  const { id } = await params;
  return <TeachSession key={id} lectureId={id} />;
}

export default function TeachPage({ params }: PageProps<"/teach/[id]">) {
  return (
    <Suspense fallback={<p className="p-8 text-center text-zinc-500">Loading lecture…</p>}>
      <Teach params={params} />
    </Suspense>
  );
}
