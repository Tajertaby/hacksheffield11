"use client";

// Tells the student when they're offline and that saved lectures still work.

import { useOnline } from "@/lib/client/useOnline";

/** Renders nothing while online. */
export default function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div role="status" className="bg-zinc-900 px-4 py-2 text-center text-sm text-white">
      📴 You&apos;re off the grid. Saved lectures still work, and Clueless grades you on this device.
    </div>
  );
}
