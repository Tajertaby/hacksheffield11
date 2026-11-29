"use client";

// Which Clueless persona the student picked, remembered on the device.

import { useSyncExternalStore } from "react";
import { DEFAULT_VOICE, isVoiceKey, type VoiceKey } from "@/shared/voices";

const KEY = "clueless:voice";
const listeners = new Set<() => void>();

/** The saved persona, or the default. */
export function getVoicePref(): VoiceKey {
  try {
    const v = localStorage.getItem(KEY);
    return isVoiceKey(v) ? v : DEFAULT_VOICE;
  } catch {
    return DEFAULT_VOICE;
  }
}

/** Saves the persona and tells every open view. */
export function setVoicePref(v: VoiceKey) {
  try {
    localStorage.setItem(KEY, v);
  } catch {
    /* storage disabled: the choice lasts until reload */
  }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb); // other tabs
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

/** The current persona, updating when it changes. */
export function useVoicePref(): VoiceKey {
  return useSyncExternalStore(subscribe, getVoicePref, () => DEFAULT_VOICE);
}
