"use client";

// Shown when a page crashes while rendering. The header and footer stay, so people can still move
// around, and "Try again" re-fetches and re-renders just the broken page without a full reload.

import Link from "next/link";
import { useEffect, useState } from "react";

/** Offers a retry, a way home and, when the connection is gone, the lectures that work offline. */
export default function PageError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    console.error(error);
    // navigator only exists in the browser, so this is read after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOffline(!navigator.onLine);
  }, [error]);

  return (
    <main className="page flex max-w-xl flex-col items-start gap-4">
      <h1 className="text-3xl font-extrabold tracking-tight">Something went wrong on this page</h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        {offline
          ? "You look offline, which might be why. Lectures saved on this device still work."
          : "It's our fault, not yours. Trying again usually fixes it. Your saved work isn't affected."}
      </p>
      <div className="mt-2 flex flex-wrap gap-3">
        <button type="button" onClick={() => retry()} className="btn btn-primary min-h-11">
          Try again
        </button>
        {offline ? (
          <Link href="/offline" className="btn btn-secondary min-h-11">
            Saved lectures
          </Link>
        ) : (
          <Link href="/" className="btn btn-secondary min-h-11">
            Go home
          </Link>
        )}
      </div>
      {error.digest && <p className="text-xs text-zinc-500">Error reference: {error.digest}</p>}
    </main>
  );
}
