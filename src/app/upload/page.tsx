import Link from "next/link";
import UploadForm from "@/components/upload/UploadForm";

export const metadata = { title: "Upload a lecture · Clueless" };

export default function UploadPage() {
  return (
    <main className="mx-auto w-full max-w-xl p-6 pb-16">
      <Link href="/" className="text-sm text-zinc-500 underline">
        ← Home
      </Link>
      <h1 className="mt-4 text-2xl font-bold">Upload a lecture</h1>
      <p className="mt-1 mb-6 text-zinc-600 dark:text-zinc-400">
        Add the recording and slides. We&apos;ll turn them into a study pack so Clueless knows what to ask.
      </p>
      <UploadForm />
    </main>
  );
}
