import Link from "next/link";
import SavedLectures from "@/components/offline/SavedLectures";

export const metadata = { title: "Offline · Clueless" };

// Served by the service worker for any page that isn't cached while you're offline.
export default function OfflinePage() {
  return (
    <main className="mx-auto w-full max-w-xl p-6">
      <h1 className="text-2xl font-bold">You&apos;re off the grid 📴</h1>
      <p className="mb-6 mt-2 text-zinc-600 dark:text-zinc-400">
        That page isn&apos;t saved on this device. You can still teach Clueless any lecture below. It&apos;ll grade you
        on your device and give you a gap report.
      </p>
      <SavedLectures />
      <Link href="/" className="mt-6 inline-block text-sm text-zinc-500 underline">
        Home
      </Link>
    </main>
  );
}
