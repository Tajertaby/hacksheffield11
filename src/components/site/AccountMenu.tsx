"use client";

import Link from "next/link";
import { initials, useAccount } from "@/lib/client/account";

/** Header account control: the signed-in username, or a "Sign in" button. */
export default function AccountMenu() {
  const profile = useAccount();
  if (profile === undefined) return <span className="h-9 w-24" aria-hidden />;
  if (!profile) {
    return (
      <Link href="/sign-in" className="btn btn-primary px-4 py-2">
        Sign in
      </Link>
    );
  }
  return (
    <Link
      href="/sign-in"
      className="flex items-center gap-2 rounded-full border border-zinc-200 bg-white py-1 pr-3 pl-1 text-sm font-medium hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-800"
      aria-label={`Your account: ${profile.username}`}
    >
      <span
        aria-hidden
        className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white"
      >
        {initials(profile)}
      </span>
      <span className="max-w-[9rem] truncate">{profile.username}</span>
    </Link>
  );
}
