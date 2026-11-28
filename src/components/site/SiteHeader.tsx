import Link from "next/link";
import { Suspense } from "react";
import AccountMenu from "./AccountMenu";
import Logo from "./Logo";
import NavLinks, { StaticNavLinks } from "./NavLinks";
import ReadingPreferences from "@/components/settings/ReadingPreferences";

export default function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-rule bg-paper">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-2 px-5 sm:gap-8 sm:px-8">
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
