"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DEMO_LECTURE_ID } from "@/shared/fixtures/demo-pack";

const NAV = [
  { href: "/", label: "Home", match: "/" },
  { href: `/teach/${DEMO_LECTURE_ID}`, label: "Demo lecture", match: "/teach" },
  { href: "/upload", label: "Upload", match: "/upload" },
  { href: "/progress", label: "Progress", match: "/progress" },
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

export default function NavLinks() {
  const pathname = usePathname();
  return NAV.map((item) => {
    const active = pathname === item.match || pathname.startsWith(item.match + "/");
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
