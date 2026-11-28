"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DEMO_LECTURE_ID } from "@/shared/fixtures/demo-pack";

const NAV = [
  { href: `/teach/${DEMO_LECTURE_ID}`, label: "Demo lecture", match: "/teach" },
  { href: "/upload", label: "Upload", match: "/upload" },
  { href: "/progress", label: "Progress", match: "/progress" },
];

const base = "btn btn-ghost px-3 py-2";
const activeStyle = "bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100";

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
    const active = pathname.startsWith(item.match);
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
