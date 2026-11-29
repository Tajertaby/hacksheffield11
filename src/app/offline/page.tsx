// Shown by the service worker when a page isn't cached and there's no connection. It lists the
// lectures that do work offline.

/** Fallback page served when the requested route is unavailable offline. */
import SavedLectures from "@/components/offline/SavedLectures";

/** Identify the offline fallback in the browser tab. */
/** Browser tab title. */
export const metadata = { title: "Offline · Clueless" };

// Served by the service worker for any page that isn't cached while you're offline.
export default function OfflinePage() {
  return (
    <main className="page max-w-2xl">
      <h1 className="text-3xl font-extrabold tracking-tight">You&apos;re off the grid 📴</h1>
      <p className="mt-2 mb-6 text-zinc-600 dark:text-zinc-400">
        That page isn&apos;t saved on this device. You can still teach Clueless any lecture below. It&apos;ll grade you
        on your device and give you a gap report.
      </p>
      <SavedLectures />
    </main>
  );
}
