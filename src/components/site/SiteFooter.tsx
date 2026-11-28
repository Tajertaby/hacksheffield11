"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function SiteFooter() {
  // The teach screen fills the viewport like an app, so it has no footer.
  if (usePathname().startsWith("/teach")) return null;
  return (
    <footer className="border-t border-zinc-200 dark:border-zinc-800">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-4 py-6 text-sm text-zinc-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 2xl:max-w-6xl">
        <p>Made at HackSheffield11 for anyone revising on their own.</p>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5">
          <Link href="/offline" className="inline-flex min-h-11 items-center hover:text-ink">
            Offline lectures
          </Link>
          <Link href="/upload" className="inline-flex min-h-11 items-center hover:text-ink">
            Upload
          </Link>
          <Link href="/sign-in" className="inline-flex min-h-11 items-center hover:text-ink">
            Account
          </Link>
        </nav>
      </div>
    </footer>
  );
}
