"use client";

// Choosing which Clueless to teach: Jess, Will or Charlie, each with a sample line.

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { speak, speakLocally, stopSpeaking } from "@/lib/client/api";
import { setVoicePref, useVoicePref } from "@/lib/client/voice-pref";
import { getVoice, VOICES, type VoiceKey } from "@/shared/voices";

/** The three persona cards on the intro screen; picking one plays its sample. */
export default function VoicePicker({ localOnly = false }: { localOnly?: boolean }) {
  const selected = useVoicePref();
  const [playing, setPlaying] = useState<VoiceKey | null>(null);

  async function choose(key: VoiceKey) {
    setVoicePref(key);
    setPlaying(key);
    await (localOnly ? speakLocally(getVoice(key).sample, key) : speak(getVoice(key).sample, key));
    setPlaying((p) => (p === key ? null : p));
  }

  return (
    <fieldset className="w-full max-w-md">
      <legend className="mb-2 text-sm font-medium">Pick your Clueless</legend>
      <div role="radiogroup" aria-label="Clueless voice" className="grid grid-cols-3 gap-2">
        {VOICES.map((v) => {
          const isSelected = v.key === selected;
          return (
            <button
              key={v.key}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => (playing === v.key ? (stopSpeaking(), setPlaying(null)) : void choose(v.key))}
              data-persona={v.key}
              className="persona-card leaf flex flex-col items-center gap-1 border-2 p-3 text-center"
            >
              <span className="flex h-8 w-8 items-center justify-center" aria-hidden>
                {v.icon ? (
                  <Image src={v.icon} alt="" width={32} height={32} className="h-8 w-8 object-contain" />
                ) : (
                  <span className="text-2xl">{v.emoji}</span>
                )}
              </span>
              <span className="font-semibold">{v.name}</span>
              <span className="text-xs leading-snug text-zinc-500">{v.vibe}</span>
              <span className="mt-1 text-xs text-zinc-500" aria-hidden>
                {playing === v.key ? "■ Stop" : "▶ Hear"}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/** A compact persona menu for the teach header once the session has started. */
export function VoiceSelect() {
  const selected = useVoicePref();
  const voice = getVoice(selected);
  const menu = useRef<HTMLDetailsElement>(null);
  // Where to draw the list: fixed to the screen under the button, so a scrolling toolbar can't clip it.
  const [spot, setSpot] = useState<{ top: number; left: number } | null>(null);
  function place() {
    const button = menu.current?.querySelector("summary")?.getBoundingClientRect();
    if (!button) return;
    const half = 120; // roughly half the list's width: keep it inside the screen edges
    const centre = button.left + button.width / 2;
    setSpot({ top: button.bottom + 8, left: Math.min(Math.max(centre, half + 8), window.innerWidth - half - 8) });
  }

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

  return (
    <details ref={menu} className="relative" onToggle={(e) => e.currentTarget.open && place()}>
      <summary
        aria-label={`Clueless voice: ${voice.name}`}
        className="btn btn-secondary h-10 min-h-10 w-full cursor-pointer list-none gap-2 px-3 py-1.5 text-sm whitespace-nowrap xl:w-auto [&::-webkit-details-marker]:hidden"
      >
        <span className="flex h-6 w-6 shrink-0 items-center justify-center" aria-hidden>
          {voice.icon ? (
            <Image src={voice.icon} alt="" width={24} height={24} className="h-6 w-6 object-contain" />
          ) : (
            <span>{voice.emoji}</span>
          )}
        </span>
        <span className="max-w-20 truncate">{voice.name}</span>
        <span aria-hidden className="text-lg leading-none">
          ▾
        </span>
      </summary>
      <div
        role="group"
        aria-label="Choose Clueless voice"
        style={spot ? { top: spot.top, left: spot.left } : undefined}
        className="card fixed z-50 flex max-h-[min(70dvh,24rem)] w-max -translate-x-1/2 flex-col gap-1 overflow-y-auto overscroll-contain p-2"
      >
        {VOICES.map((v) => (
          <button
            key={v.key}
            type="button"
            aria-pressed={v.key === selected}
            onClick={() => {
              setVoicePref(v.key);
              if (menu.current) menu.current.open = false;
            }}
            className={`flex min-h-11 items-center gap-3 rounded-md px-2 py-1 text-left whitespace-nowrap hover:bg-zinc-100 dark:hover:bg-zinc-800 ${
              v.key === selected ? "bg-zinc-100 dark:bg-zinc-800" : ""
            }`}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center" aria-hidden>
              {v.icon ? (
                <Image src={v.icon} alt="" width={36} height={36} className="h-9 w-9 object-contain" />
              ) : (
                <span className="text-2xl">{v.emoji}</span>
              )}
            </span>
            <span className="font-semibold">{v.name}</span>
          </button>
        ))}
      </div>
    </details>
  );
}
