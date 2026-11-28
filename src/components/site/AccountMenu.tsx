"use client";

import Link from "next/link";
import { initials, useAccount } from "@/lib/client/account";

/** Header account control: the signed-in username, or a "Sign in" button. */
export default function AccountMenu() {
  const profile = useAccount();
  if (profile === undefined) return <span className="h-9 w-24" aria-hidden />;
  if (!profile) {
    return (
      <Link href="/sign-in" className="btn btn-secondary min-h-11 px-4 py-1.5 whitespace-nowrap">
        Sign in
      </Link>
    );
  }
  return (
    <Link
      href="/sign-in"
      className="flex min-h-11 items-center gap-2 font-semibold text-ink hover:underline hover:decoration-rule hover:decoration-2 hover:underline-offset-4"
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
