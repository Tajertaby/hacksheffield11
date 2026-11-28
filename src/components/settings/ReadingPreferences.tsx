"use client";

import { useEffect, useState } from "react";

const choices = {
  largeText: "Larger text",
  spacedText: "Dyslexia-friendly spacing",
  contrast: "Higher contrast",
} as const;
type Choice = keyof typeof choices;
const keys = Object.keys(choices) as Choice[];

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
    <details className="relative text-sm">
      <summary className="inline-flex h-10 cursor-pointer list-none items-center rounded-lg border border-white bg-white px-3 font-medium text-black hover:bg-zinc-100 [&::-webkit-details-marker]:hidden">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="mr-2 h-5 w-5">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 7v14m0-14C10.5 5.7 8.6 5 6.5 5 5.3 5 4.1 5.2 3 5.7v14c1.1-.5 2.3-.7 3.5-.7 2.1 0 4 .7 5.5 2m0-14c1.5-1.3 3.4-2 5.5-2 1.2 0 2.4.2 3.5.7v14c-1.1-.5-2.3-.7-3.5-.7-2.1 0-4 .7-5.5 2" />
        </svg>
        <span>Reading settings</span>
      </summary>
      <fieldset className="absolute top-full right-0 z-10 mt-2 flex min-w-max flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 text-zinc-900 shadow-lg dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100">
        <legend className="sr-only">Reading settings</legend>
        {keys.map((k) => (
          <label key={k} className="flex items-center gap-2">
            <input
              type="checkbox"
              className="accent-zinc-900 dark:accent-zinc-100"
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
