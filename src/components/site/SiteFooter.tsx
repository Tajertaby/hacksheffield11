"use client";

// The footer. Hidden on the teach and chat screens, which fill the viewport like an app.

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Secondary links, including the contact form with the current page filled in. */
export default function SiteFooter() {
  // The teach and chat screens fill the viewport like an app, so they have no footer.
  const path = usePathname();
  if (path.startsWith("/teach") || path.startsWith("/ask")) return null;
  return (
    <footer className="border-t border-zinc-200 dark:border-zinc-800">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-4 py-6 text-sm text-zinc-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 2xl:max-w-6xl">
        <p>Made at HackSheffield11 for anyone revising on their own.</p>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5">
          <Link href="/ask" className="inline-flex min-h-11 items-center hover:text-ink">
            Ask AI
          </Link>
          <Link
            href={`/contact?from=${encodeURIComponent(path)}`}
            className="inline-flex min-h-11 items-center hover:text-ink"
          >
            Contact us
          </Link>
          <Link href="/offline" className="inline-flex min-h-11 items-center hover:text-ink">
            Offline lectures
          </Link>
          <Link href="/upload" className="inline-flex min-h-11 items-center hover:text-ink">
            Upload
          </Link>
          <Link href="/sign-in" className="inline-flex min-h-11 items-center hover:text-ink">
            Account
          </Link>
          <Link href="/privacy" className="inline-flex min-h-11 items-center hover:text-ink">
            Your data
          </Link>
        </nav>
      </div>
    </footer>
  );
}
