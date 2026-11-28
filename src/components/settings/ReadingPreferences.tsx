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
    <details className="mx-auto w-full max-w-2xl px-4 py-1 text-sm">
      <summary className="cursor-pointer">Reading settings</summary>
      <fieldset className="flex flex-wrap gap-4 py-2">
        <legend className="sr-only">Reading settings</legend>
        {keys.map((k) => (
          <label key={k} className="flex items-center gap-2">
            <input type="checkbox" checked={selected.includes(k)} onChange={() => toggle(k)} />
            {choices[k]}
          </label>
        ))}
      </fieldset>
    </details>
  );
}
