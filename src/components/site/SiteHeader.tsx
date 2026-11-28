import Link from "next/link";
import { Suspense } from "react";
import AccountMenu from "./AccountMenu";
import CompactHeaderMenu from "./CompactHeaderMenu";
import LanguagePicker from "./LanguagePicker";
import Logo from "./Logo";
import NavLinks, { StaticNavLinks } from "./NavLinks";
import UploadStatus from "./UploadStatus";
import ReadingPreferences from "@/components/settings/ReadingPreferences";

export default function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-rule bg-white">
      <div className="flex h-14 w-full items-center gap-2 px-5 sm:px-8">
        <Link href="/" aria-label="Clueless home" className="flex min-h-11 shrink-0 items-center">
          <Logo />
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-0 lg:flex lg:gap-1">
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
        <div className="ml-auto hidden items-center gap-0 lg:flex lg:gap-1">
          <LanguagePicker />
          <ReadingPreferences />
          <AccountMenu />
        </div>
        <CompactHeaderMenu />
      </div>
    </header>
  );
}
