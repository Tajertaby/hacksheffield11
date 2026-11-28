"use client";

import { useEffect, useRef, useState } from "react";
import { LANGUAGES, languageFor } from "@/lib/client/language";

const STORAGE_KEY = "clueless:lang";

function getSiteLang() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved && LANGUAGES.some((language) => language.code === saved) ? saved : "en";
  } catch {
    return "en";
  }
}

function setSiteLang(code: string) {
  try {
    localStorage.setItem(STORAGE_KEY, code);
  } catch {
    /* lasts for this visit */
  }
}

/** Header menu for the website language. Names are shown in their own language and never translated. */
export default function LanguagePicker() {
  const [code, setCode] = useState("en");
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    // The saved language is browser-only, so it's read after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCode(getSiteLang());
    const close = (e: Event) => {
      const el = menu.current;
      if (!el?.open) return;
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !el.contains(e.target as Node)) el.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  const current = languageFor(code);
  return (
    <details ref={menu} className="relative" translate="no">
      <summary
        className="btn min-h-11 cursor-pointer list-none gap-1.5 px-2 py-2 text-zinc-600 transition-colors hover:text-ink hover:underline hover:decoration-pen hover:decoration-2 hover:underline-offset-[6px] focus-visible:underline focus-visible:decoration-pen focus-visible:decoration-2 focus-visible:underline-offset-[6px] [&::-webkit-details-marker]:hidden"
        aria-label={`Language: ${current.name}`}
        title="Language"
      >
        <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3Z" />
        </svg>
        <span className="text-sm font-semibold uppercase">{current.code}</span>
      </summary>
      <ul
        className="card absolute top-full left-1/2 z-50 mt-2 grid w-max max-w-[calc(100vw-2rem)] max-h-[70vh] -translate-x-1/2 grid-cols-2 gap-1 overflow-y-auto p-2"
        aria-label="Choose a language"
      >
        {LANGUAGES.map((l) => (
          <li key={l.code}>
            <button
              type="button"
              lang={l.code}
              onClick={() => {
                if (l.code === code) return;
                setSiteLang(l.code);
                setCode(l.code);
              }}
              aria-current={l.code === code ? "true" : undefined}
              className={`flex min-h-11 w-full items-center rounded-md px-3 text-left ${l.code === code ? "bg-zinc-100 font-bold text-ink" : "hover:bg-zinc-50"}`}
            >
              {l.name}
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
