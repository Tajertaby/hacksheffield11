"use client";
// The student's chosen Clueless voice, saved on this device.
import { useSyncExternalStore } from "react";
import { DEFAULT_VOICE, isVoiceKey, type VoiceKey } from "@/shared/voices";

const KEY = "clueless:voice";
const listeners = new Set<() => void>();

export function getVoicePref(): VoiceKey {
  try {
    const v = localStorage.getItem(KEY);
    return isVoiceKey(v) ? v : DEFAULT_VOICE;
  } catch {
    return DEFAULT_VOICE;
  }
}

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

export function useVoicePref(): VoiceKey {
  return useSyncExternalStore(subscribe, getVoicePref, () => DEFAULT_VOICE);
}
