import Link from "next/link";
import HomeButton from "@/components/HomeButton";
import ReadingPreferences from "@/components/settings/ReadingPreferences";

export default function AppSidebar() {
  return (
    <header className="w-full border-b border-zinc-800 bg-black text-white">
      <nav
        aria-label="Main navigation"
        className="flex w-full items-center justify-start gap-2 px-6 py-3"
      >
        <HomeButton />
        <ReadingPreferences />
        <Link
          href="/sign-in"
          className="inline-flex h-10 items-center rounded-lg border border-white bg-white px-3 text-sm font-medium text-black hover:bg-zinc-100"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="mr-2 h-5 w-5">
            <circle cx="12" cy="8" r="3.5" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 20a7 7 0 0 1 14 0" />
          </svg>
          <span>Sign in / Account</span>
        </Link>
      </nav>
    </header>
  );
}
