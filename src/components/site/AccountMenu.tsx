"use client";

// The header's account control: the username when signed in, otherwise a sign-in link.

import Link from "next/link";
import { initials, useAccount } from "@/lib/client/account";

/** Header account control: the signed-in username, or a sign-in link. */
export default function AccountMenu() {
  const profile = useAccount();
  if (profile === undefined) return <span className="h-9 w-24" aria-hidden />;
  if (!profile) {
    return (
      <Link
        href="/sign-in"
        className="inline-flex min-h-11 items-center px-2 font-semibold whitespace-nowrap text-zinc-600 hover:text-ink hover:underline hover:decoration-pen hover:decoration-2 hover:underline-offset-[6px] focus-visible:underline focus-visible:decoration-pen focus-visible:decoration-2 focus-visible:underline-offset-[6px]"
      >
        Sign in
      </Link>
    );
  }
  return (
    <Link
      href="/sign-in"
      className="flex min-h-11 items-center gap-2 px-2 font-semibold text-ink hover:underline hover:decoration-rule hover:decoration-2 hover:underline-offset-4"
      aria-label={`Your account: ${profile.username}`}
    >
      <span
        aria-hidden
        className="flex h-8 w-8 items-center justify-center rounded-full bg-ink text-xs font-bold text-white"
      >
        {initials(profile)}
      </span>
      <span className="max-w-[9rem] truncate">{profile.username}</span>
    </Link>
  );
}
