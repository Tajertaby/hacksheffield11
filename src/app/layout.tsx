// Every page's frame: fonts, the header and footer, the offline banner, and the service worker that
// makes saved lectures work without a connection.

import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Fraunces, Kalam } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";
import OfflineBanner from "@/components/offline/OfflineBanner";
import ServiceWorkerRegister from "@/components/offline/ServiceWorkerRegister";
import SiteFooter from "@/components/site/SiteFooter";
import Scenery from "@/components/site/Scenery";
import SiteHeader from "@/components/site/SiteHeader";
import TreeGrowthToast from "@/components/site/TreeGrowthToast";
import { READING_BOOT_SCRIPT } from "@/lib/client/reading";

// Atkinson Hyperlegible was designed for low-vision readers, so it carries the body text. Fraunces
// is the warm serif for titles and for what Clueless says; Kalam is only for handwritten marks.
// Atkinson is served from the repo (the variable font from google/fonts, OFL licensed, every weight
// in one 48KB file): Next has no size data for it in next/font/google, so loading it from there
// printed a warning on every compile. A local file lets Next measure the font itself.
const atkinson = localFont({
  src: "./fonts/AtkinsonHyperlegibleNext.woff2",
  variable: "--font-atkinson",
  weight: "200 800",
  display: "swap",
});
const kalam = Kalam({ variable: "--font-kalam", weight: ["400", "700"], subsets: ["latin"] });
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin", "latin-ext"], axes: ["opsz", "SOFT"] });

const description = "Teach the lecture to a classmate who missed it.";

/**
 * Default title, description and link-preview tags for every page. metadataBase turns the preview
 * image into a full URL, which sites need to fetch it; APP_BASE_URL is the public address when hosted.
 */
export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_BASE_URL || "http://localhost:3000"),
  title: "Clueless",
  description,
  applicationName: "Clueless",
  openGraph: { title: "Clueless", description, siteName: "Clueless", type: "website", locale: "en_GB" },
  twitter: { card: "summary_large_image", title: "Clueless", description },
};

/** Matches the manifest, so the phone's status bar blends with the installed app. */
export const viewport: Viewport = { themeColor: "#000000" };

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
        <TreeGrowthToast />
      </body>
    </html>
  );
}
