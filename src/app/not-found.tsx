// The 404 page, for a mistyped address or an old link to a page that no longer exists. Lectures and
// reports that can't be found are handled on their own pages, so this only covers unknown URLs.

import Link from "next/link";

/** Browser tab title. */
export const metadata = { title: "Page not found · Clueless" };

/** Points people back to the places they most likely meant to go. */
export default function NotFound() {
  return (
    <main className="page flex max-w-xl flex-col items-start gap-4">
      <p className="text-sm font-semibold tracking-wide text-zinc-500 uppercase">404</p>
      <h1 className="text-3xl font-extrabold tracking-tight">Clueless has never heard of this page</h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        The address might be mistyped, or the link is out of date. Your lectures and reports are still where you left
        them.
      </p>
      <div className="mt-2 flex flex-wrap gap-3">
        <Link href="/" className="btn btn-primary min-h-11">
          Go home
        </Link>
        <Link href="/current-lesson" className="btn btn-secondary min-h-11">
          My current lesson
        </Link>
      </div>
    </main>
  );
}
