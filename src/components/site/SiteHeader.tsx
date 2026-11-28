import Link from "next/link";
import { Suspense } from "react";
import AccountMenu from "./AccountMenu";
import Logo from "./Logo";
import NavLinks, { StaticNavLinks } from "./NavLinks";
import ReadingPreferences from "@/components/settings/ReadingPreferences";

export default function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/85 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/85">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-2 px-4 sm:gap-6 sm:px-6">
        <Link href="/" aria-label="Clueless home" className="shrink-0">
          <Logo />
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-1 sm:flex">
          <Suspense fallback={<StaticNavLinks />}>
            <NavLinks />
          </Suspense>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ReadingPreferences />
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}
