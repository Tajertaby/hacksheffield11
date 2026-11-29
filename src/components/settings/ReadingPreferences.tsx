"use client";

// Reading settings: larger text, dyslexia-friendly spacing and higher contrast. Saved on the
// device.

import { useEffect, useRef, useState } from "react";

const choices = {
  largeText: "Larger text",
  spacedText: "Dyslexia-friendly spacing",
  contrast: "Higher contrast",
} as const;
type Choice = keyof typeof choices;
const keys = Object.keys(choices) as Choice[];

/** Applies each setting as a class on <html> so it affects the whole site. */
export default function ReadingPreferences() {
  const [selected, setSelected] = useState<Choice[]>([]);
  useEffect(() => {
    let saved: Choice[] = [];
    try {
      const stored: unknown = JSON.parse(localStorage.getItem("clueless:reading") || "[]");
      if (Array.isArray(stored)) saved = keys.filter((k) => stored.includes(k));
    } catch {
      /* defaults work without persistent storage */
    }
    for (const k of keys) document.documentElement.classList.toggle(k, saved.includes(k));
    // Read browser-only saved preferences after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelected(saved);
  }, []);
  // Close the menu on a tap or click anywhere outside it, or with Escape.
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (event: Event) => {
      const el = menu.current;
      if (!el?.open) return;
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        el.open = false;
        el.querySelector("summary")?.focus();
      } else if (!el.contains(event.target as Node)) {
        el.open = false;
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);

  function toggle(k: Choice) {
    const next = selected.includes(k) ? selected.filter((v) => v !== k) : [...selected, k];
    document.documentElement.classList.toggle(k, next.includes(k));
    setSelected(next);
    try {
      localStorage.setItem("clueless:reading", JSON.stringify(next));
    } catch {
      /* lasts for this visit */
    }
  }
  return (
    <details ref={menu} className="relative">
      <summary
        className="btn group min-h-11 cursor-pointer list-none gap-0 px-2 py-2 text-zinc-600 transition-colors hover:text-ink [&::-webkit-details-marker]:hidden"
        title="Accessibility settings"
      >
        <span
          aria-hidden
          className="flex h-[25px] w-[25px] items-center justify-center text-[25px] leading-none font-black text-black"
        >
          ♿︎
        </span>
        <span className="group-focus-visible:underline group-focus-visible:decoration-pen group-focus-visible:decoration-2 group-focus-visible:underline-offset-[6px] hover:underline hover:decoration-pen hover:decoration-2 hover:underline-offset-[6px]">
          Accessibility
        </span>
      </summary>
      <fieldset className="card absolute top-full left-1/2 z-50 mt-2 flex max-h-[min(70dvh,24rem)] w-[min(18rem,calc(100vw-2rem))] -translate-x-1/2 flex-col gap-1 overflow-y-auto overscroll-contain p-4 text-base">
        <legend className="sr-only">Accessibility settings</legend>
        <p className="font-semibold">Accessibility settings</p>
        {keys.map((k) => (
          <label key={k} className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              className="h-5 w-5 shrink-0 accent-ink"
              checked={selected.includes(k)}
              onChange={() => toggle(k)}
            />
            {choices[k]}
          </label>
        ))}
      </fieldset>
    </details>
  );
}
