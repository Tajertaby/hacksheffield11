import Link from "next/link";
import { Suspense } from "react";
import AccountMenu from "./AccountMenu";
import Logo from "./Logo";
import NavLinks, { StaticNavLinks } from "./NavLinks";
import UploadStatus from "./UploadStatus";
import ReadingPreferences from "@/components/settings/ReadingPreferences";

export default function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-rule bg-paper">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-full h-12 bg-gradient-to-b from-violet-500/20 via-violet-500/10 to-transparent"
      />
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-2 px-5 sm:gap-8 sm:px-8 2xl:max-w-6xl">
        <Link href="/" aria-label="Clueless home" className="flex min-h-11 shrink-0 items-center">
          <Logo />
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-1 sm:flex">
          <Suspense fallback={<StaticNavLinks />}>
            <NavLinks />
          </Suspense>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Suspense fallback={null}>
            <UploadStatus />
          </Suspense>
          <ReadingPreferences />
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}
