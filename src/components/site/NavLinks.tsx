"use client";

// Main navigation links. Kept separate because reading the current path needs a Suspense boundary.

/** Shared navigation for desktop and compact headers. */
import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "Home", match: "/" },
  { href: "/current-lesson", label: "Current lesson", match: "/current-lesson" },
  { href: "/upload", label: "Upload", match: "/upload" },
  { href: "/progress", label: "Progress", match: "/progress" },
  { href: "/leaderboards", label: "Leaderboards", match: "/leaderboards" },
  { href: "/ask", label: "Ask AI", match: "/ask" },
];

const base =
  "inline-flex min-h-11 items-center px-1 font-semibold whitespace-nowrap text-zinc-600 hover:text-ink hover:underline hover:decoration-pen hover:decoration-2 hover:underline-offset-[6px] focus-visible:underline focus-visible:decoration-pen focus-visible:decoration-2 focus-visible:underline-offset-[6px]";
// The current page is underlined like a ruled line, not boxed.
const activeStyle = "text-ink underline decoration-pen decoration-2 underline-offset-[6px]";

/** Plain links: the static fallback before the current path is known. */
export function StaticNavLinks() {
  return NAV.map((item) => (
    <Link key={item.href} href={item.href} className={base}>
      {item.label}
    </Link>
  ));
}

/** Identify personal lecture pages and their slides as part of Current lesson. */
/** Underlines the link for the current section. */
export default function NavLinks() {
  const pathname = usePathname();
  return NAV.map((item) => {
    const teaching = pathname.startsWith("/teach/");
    const active =
      pathname === item.match || pathname.startsWith(item.match + "/") || (item.href === "/current-lesson" && teaching);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={`${base} ${active ? activeStyle : ""}`}
      >
        {item.label}
      </Link>
    );
  });
}
