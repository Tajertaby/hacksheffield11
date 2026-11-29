// The header on every page.

/** Shared navigation and account controls for every page. */
import Link from "next/link";
import { Suspense } from "react";
import AccountMenu from "./AccountMenu";
import CompactHeaderMenu from "./CompactHeaderMenu";
import Logo from "./Logo";
import NavLinks, { StaticNavLinks } from "./NavLinks";
import UploadStatus from "./UploadStatus";
import HeaderHeight from "./HeaderHeight";
import ReadingPreferences from "@/components/settings/ReadingPreferences";
import StreakBadge from "./StreakBadge";

/** Show the main navigation or its compact version according to screen width. */
/**
 * Full navigation on desktop, a compact menu on phones, and the background-upload pill at every
 * size.
 */
export default function SiteHeader() {
  return (
    <header className="@container sticky top-0 z-40 border-b border-rule bg-white/85 backdrop-blur-md">
      {/* A size container: the full links show only while they fit at the current text size (container
          queries measure rem at the reader's chosen size, unlike screen breakpoints), else the Menu.
          Wrapping stays as a last resort, and HeaderHeight tells full-height pages how tall it is. */}
      <HeaderHeight />
      <div className="flex min-h-14 w-full flex-wrap items-center gap-1 px-5 sm:px-8 @min-[72rem]:gap-0 @min-[80rem]:gap-2">
        <Link href="/" aria-label="Clueless home" className="flex min-h-11 shrink-0 items-center">
          <Logo />
        </Link>
        <nav
          aria-label="Main"
          className="hidden min-w-0 flex-wrap items-center gap-0 @min-[72rem]:flex @min-[80rem]:gap-1"
        >
          <Suspense fallback={<StaticNavLinks />}>
            <NavLinks />
          </Suspense>
        </nav>
        {/* The upload pill shows at every size: uploads carry on in the background on phones too. */}
        <div className="flex items-center">
          <Suspense fallback={null}>
            <UploadStatus />
          </Suspense>
        </div>
        {/* Pushes the account controls (or the Menu) to the right. */}
        <div className="ml-auto flex shrink-0 items-center">
          <StreakBadge />
        </div>
        <div className="hidden shrink-0 items-center gap-0 @min-[72rem]:flex @min-[80rem]:gap-1">
          <ReadingPreferences />
          <AccountMenu />
        </div>
        <CompactHeaderMenu />
      </div>
    </header>
  );
}
