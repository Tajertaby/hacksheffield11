"use client";

// The Accessibility menu: sliders for text size, letter spacing, line spacing and contrast, plus an
// easier-to-read font. Changes apply to the whole site as you drag and are saved on the device.

import { useEffect, useId, useRef, useState } from "react";
import {
  applyReading,
  DEFAULT_READING,
  loadReading,
  READING_RANGE,
  saveReading,
  type Reading,
} from "@/lib/client/reading";

const SYNC = "clueless:reading-changed";
const CONTRAST = ["Standard", "Stronger", "Maximum"] as const;
const pct = (v: number) => `${Math.round(v * 100)}%`;

/** One labelled slider whose current value is shown and read out in words. */
function Slider({
  id,
  label,
  value,
  min,
  max,
  step,
  text,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  text: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        <output htmlFor={id} className="text-sm text-zinc-600 tabular-nums">
          {text}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={text}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-11 w-full cursor-pointer accent-ink"
      />
    </div>
  );
}

/**
 * The header's Accessibility button and its settings panel. Inside the phone menu (inline) the panel
 * opens in place, so it scrolls with the menu instead of floating off the edge of the screen. In the
 * desktop header it opens from the button's right edge, so large text can't push it off screen.
 */
export default function ReadingPreferences({ inline = false }: { inline?: boolean }) {
  const [reading, setReading] = useState<Reading>(DEFAULT_READING);
  const uid = useId();
  useEffect(() => {
    const saved = loadReading();
    applyReading(saved);
    saveReading(saved); // also moves settings saved in the old on/off format to the new one
    // Read browser-only saved preferences after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReading(saved);
    // The header and the phone menu each have a copy of this panel: keep them showing the same values.
    const sync = (e: Event) => setReading((e as CustomEvent<Reading>).detail);
    window.addEventListener(SYNC, sync);
    return () => window.removeEventListener(SYNC, sync);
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

  function update(change: Partial<Reading>) {
    const next = { ...reading, ...change };
    applyReading(next);
    saveReading(next);
    setReading(next);
    window.dispatchEvent(new CustomEvent(SYNC, { detail: next }));
  }
  const isDefault = JSON.stringify(reading) === JSON.stringify(DEFAULT_READING);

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
      <fieldset
        className={`flex flex-col gap-3 text-base ${
          inline
            ? "mt-2 w-[min(18rem,calc(100vw-4rem))] border-t border-rule px-1 pt-3"
            : "card absolute top-full right-0 z-50 mt-2 max-h-[min(80dvh,34rem)] w-[min(20rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain p-4"
        }`}
      >
        <legend className="sr-only">Accessibility settings</legend>
        <p className="font-semibold">Accessibility settings</p>
        <Slider
          id={`${uid}-size`}
          label="Text size"
          {...READING_RANGE.size}
          value={reading.size}
          text={pct(reading.size)}
          onChange={(size) => update({ size })}
        />
        <Slider
          id={`${uid}-letter`}
          label="Letter spacing"
          {...READING_RANGE.letter}
          value={reading.letter}
          text={reading.letter ? `+${Math.round(reading.letter * 100)}%` : "Normal"}
          onChange={(letter) => update({ letter })}
        />
        <Slider
          id={`${uid}-line`}
          label="Line spacing"
          {...READING_RANGE.line}
          value={reading.line}
          text={reading.line === DEFAULT_READING.line ? "Normal" : `${reading.line.toFixed(2)}×`}
          onChange={(line) => update({ line })}
        />
        <Slider
          id={`${uid}-contrast`}
          label="Contrast"
          min={0}
          max={2}
          step={1}
          value={reading.contrast}
          text={CONTRAST[reading.contrast]}
          onChange={(c) => update({ contrast: (c === 1 || c === 2 ? c : 0) as Reading["contrast"] })}
        />
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            className="h-5 w-5 shrink-0 accent-ink"
            checked={reading.font}
            onChange={(e) => update({ font: e.target.checked })}
          />
          Easier-to-read font
        </label>
        <button
          type="button"
          className="btn btn-secondary min-h-11 self-start px-4 py-1.5 text-sm"
          disabled={isDefault}
          onClick={() => update(DEFAULT_READING)}
        >
          Reset to default
        </button>
      </fieldset>
    </details>
  );
}
