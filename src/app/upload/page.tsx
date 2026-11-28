import Link from "next/link";
import UploadForm from "@/components/upload/UploadForm";

export const metadata = { title: "Upload a lecture · Clueless" };

export default function UploadPage() {
  return (
    <main className="mx-auto w-full max-w-xl p-6 pb-16">
      <Link
        href="/"
        aria-label="Home"
        title="Home"
        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-zinc-300 px-3 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5">
          <path strokeLinecap="round" strokeLinejoin="round" d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1V10Z" />
        </svg>
        <span>Home</span>
      </Link>
      <h1 className="mt-4 text-2xl font-bold">Upload a lecture</h1>
      <p className="mt-1 mb-6 text-zinc-600 dark:text-zinc-400">
        Build your study pack from lecture slides, a recording, or both. Upload up to 19 MB in total.
      </p>
      <UploadForm />
    </main>
  );
}
