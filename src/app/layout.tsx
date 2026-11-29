// Every page's frame: fonts, the header and footer, the offline banner, and the service worker that
// makes saved lectures work without a connection.

import type { Metadata } from "next";
import { Suspense } from "react";
import { Atkinson_Hyperlegible_Next, Fraunces, Kalam } from "next/font/google";
import "./globals.css";
import OfflineBanner from "@/components/offline/OfflineBanner";
import ServiceWorkerRegister from "@/components/offline/ServiceWorkerRegister";
import SiteFooter from "@/components/site/SiteFooter";
import Scenery from "@/components/site/Scenery";
import SiteHeader from "@/components/site/SiteHeader";
import { READING_BOOT_SCRIPT } from "@/lib/client/reading";

// Atkinson Hyperlegible was designed for low-vision readers, so it carries the body text. Fraunces
// is the warm serif for titles and for what Clueless says; Kalam is only for handwritten marks.
const atkinson = Atkinson_Hyperlegible_Next({
  variable: "--font-atkinson",
  subsets: ["latin", "latin-ext"],
  adjustFontFallback: false,
});
const kalam = Kalam({ variable: "--font-kalam", weight: ["400", "700"], subsets: ["latin"] });
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin", "latin-ext"], axes: ["opsz", "SOFT"] });

/** Default title and description for every page. */
export const metadata: Metadata = {
  title: "Clueless",
  description: "Teach the lecture to a classmate who missed it.",
};

/** Wraps every page. The skip link lets keyboard users jump straight to the content. */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${atkinson.variable} ${kalam.variable} ${fraunces.variable} h-full antialiased`}
      // The reading-settings script below adjusts <html> before React loads, so its attributes differ.
      suppressHydrationWarning
    >
      <head>
        {/* Apply saved Accessibility settings before the first paint, so text never jumps size. */}
        <script dangerouslySetInnerHTML={{ __html: READING_BOOT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        <Scenery />
        <a
          href="#content"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2"
        >
          Skip to content
        </a>
        <SiteHeader />
        <OfflineBanner />
        <div id="content" className="flex flex-1 flex-col">
          {children}
        </div>
        <Suspense fallback={null}>
          <SiteFooter />
        </Suspense>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
