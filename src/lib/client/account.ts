"use client";

// The signed-in profile as the browser sees it, shared by the header and the account page.

import { useEffect, useState } from "react";

/** The parts of an account the browser shows. */
export interface Profile {
  username: string;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  /** False for accounts created through Auth0 (nothing to change on the password form). */
  hasPassword?: boolean;
}
/** What /api/account returns: the profile and recent practice. */
export interface AccountView {
  teachingAssistant?: boolean;
  account: Profile | null;
  history?: { id: string; title: string; date: string }[];
  /** Signed out only: whether "Continue with Auth0" is available. */
  auth0?: boolean;
}

const CHANGED = "clueless:account-changed";
const CACHE = "clueless:account";

/**
 * Fetches the account and caches it for the session, so the header doesn't flicker on each page.
 */
export async function readAccount(): Promise<AccountView> {
  const response = await fetch("/api/account", { cache: "no-store" });
  if (!response.ok) throw new Error("We couldn’t load your account. Please try again.");
  const view: AccountView = await response.json();
  try {
    if (view.account) sessionStorage.setItem(CACHE, JSON.stringify(view.account));
    else sessionStorage.removeItem(CACHE);
  } catch {
    /* the header just refetches */
  }
  return view;
}

/** Tell every mounted `useAccount` (e.g. the site header) to refresh after sign-in or sign-out. */
export function accountChanged() {
  window.dispatchEvent(new Event(CHANGED));
}

/** First name for greetings, falling back to the username. */
export function displayName(p: Profile) {
  return p.fullName?.split(" ")[0] || p.username;
}

/** Initials for the avatar circle. */
export function initials(p: Profile) {
  const parts = (p.fullName || p.username).split(/[\s_-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

/**
 * The signed-in profile: `undefined` while loading, `null` when signed out (or accounts are
 * unavailable, e.g. offline). Shows the last known profile immediately to avoid a flicker.
 */
export function useAccount() {
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    try {
      const cached = sessionStorage.getItem(CACHE);
      // Browser-only cache, read after hydration.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (cached) setProfile(JSON.parse(cached) as Profile);
    } catch {
      /* no cache */
    }
    const refresh = () =>
      readAccount()
        .then((v) => active && setProfile(v.account))
        .catch(() => active && setProfile((p) => p ?? null));
    void refresh();
    window.addEventListener(CHANGED, refresh);
    return () => {
      active = false;
      window.removeEventListener(CHANGED, refresh);
    };
  }, []);
  return profile;
}
