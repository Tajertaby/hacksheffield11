"use client";

// The header menu on small screens, holding navigation, reading settings and the account link.

/** Mobile access to site navigation and reading preferences. */
import { Suspense, useEffect, useRef, useState } from "react";
import AccountMenu from "./AccountMenu";
import NavLinks, { StaticNavLinks } from "./NavLinks";
import ReadingPreferences from "@/components/settings/ReadingPreferences";

/** Keep navigation and account actions accessible in the compact header. */
/** Closes on Escape or a tap outside, and returns focus to its button. */
export default function CompactHeaderMenu() {
  const [open, setOpen] = useState(false);
  // Where the panel starts: just below the button. The panel is fixed to the screen's right edge,
  // so it stays on screen even when large text wraps the header and moves the button left.
  const [top, setTop] = useState(0);
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        setOpen(false);
        trigger.current?.focus();
      } else if (!menu.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={menu} className="relative @min-[72rem]:hidden">
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls="compact-header-menu"
        onClick={() => {
          setTop(trigger.current?.getBoundingClientRect().bottom ?? 0);
          setOpen((value) => !value);
        }}
        className="btn btn-secondary min-h-11 px-3 py-1.5"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          {open ? <path d="m6 6 12 12M18 6 6 18" /> : <path d="M4 6h16M4 12h16M4 18h16" />}
        </svg>
        {/* Icon only when the header is very tight (large text on a phone); still named for screen readers. */}
        <span className="@max-[20rem]:sr-only">Menu</span>
      </button>
      <div
        id="compact-header-menu"
        hidden={!open}
        style={{ top: top + 8, maxHeight: `calc(100dvh - ${top + 24}px)` }}
        className="card fixed right-4 z-50 flex w-max max-w-[calc(100vw-2rem)] min-w-40 flex-col gap-2 overflow-y-auto overscroll-contain p-3 shadow-lg"
      >
        <nav aria-label="Main" className="flex flex-col" onClick={() => setOpen(false)}>
          <Suspense fallback={<StaticNavLinks />}>
            <NavLinks />
          </Suspense>
        </nav>
        <div className="flex flex-col">
          <ReadingPreferences inline />
        </div>
        <div onClick={() => setOpen(false)}>
          <AccountMenu />
        </div>
      </div>
    </div>
  );
}
