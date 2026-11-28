import { Suspense } from "react";
import ReportView from "@/components/report/ReportView";

async function Report({ params }: { params: PageProps<"/report/[sessionId]">["params"] }) {
  const { sessionId } = await params;
  return <ReportView sessionId={sessionId} />;
}

export default function ReportPage({ params }: PageProps<"/report/[sessionId]">) {
  return (
    <Suspense fallback={<p className="p-8 text-center text-zinc-500">Building your gap report…</p>}>
      <Report params={params} />
    </Suspense>
  );
}
