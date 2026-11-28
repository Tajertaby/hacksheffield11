"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function SiteFooter() {
  // The teach screen fills the viewport like an app, so it has no footer.
  if (usePathname().startsWith("/teach")) return null;
  return (
    <footer className="border-t border-zinc-200 dark:border-zinc-800">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-4 py-6 text-sm text-zinc-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>Clueless · Learn it by teaching it. Built at HackSheffield11.</p>
        <nav aria-label="Footer" className="flex gap-4">
          <Link href="/offline" className="hover:text-zinc-900 dark:hover:text-zinc-100">
            Offline lectures
          </Link>
          <Link href="/upload" className="hover:text-zinc-900 dark:hover:text-zinc-100">
            Upload
          </Link>
          <Link href="/sign-in" className="hover:text-zinc-900 dark:hover:text-zinc-100">
            Account
          </Link>
        </nav>
      </div>
    </footer>
  );
}
