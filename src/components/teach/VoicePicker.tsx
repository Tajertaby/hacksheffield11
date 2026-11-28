"use client";
import { useState } from "react";
import { speak, speakLocally, stopSpeaking } from "@/lib/client/api";
import { setVoicePref, useVoicePref } from "@/lib/client/voice-pref";
import { getVoice, VOICES, type VoiceKey } from "@/shared/voices";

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
              onClick={() =>
                playing === v.key ? (stopSpeaking(), setPlaying(null)) : void choose(v.key)
              }
              className={`flex flex-col items-center gap-1 rounded-md border-2 bg-white p-3 text-center transition ${
                isSelected ? "border-ink" : "border-rule hover:border-zinc-400"
              }`}
            >
              <span className="text-2xl" aria-hidden>
                {v.emoji}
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

export function VoiceSelect() {
  const selected = useVoicePref();
  return (
    <label className="flex items-center gap-1">
      <span className="sr-only">Clueless voice</span>
      <select
        value={selected}
        onChange={(e) => setVoicePref(e.target.value as VoiceKey)}
        className="rounded-md border border-zinc-400 bg-white px-2 py-1.5 text-sm"
      >
        {VOICES.map((v) => (
          <option key={v.key} value={v.key}>
            {v.emoji} {v.name}
          </option>
        ))}
      </select>
    </label>
  );
}
