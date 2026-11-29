"use client";

// Asks a signed-in student their name, interests and preferred explanation style, which Clueless
// uses for hints.

/** Edit teaching preferences associated with the signed-in account. */
import { useEffect, useState } from "react";
import Link from "next/link";
import type { UserProfile } from "@/shared/contract";
/** Load saved choices and display the outcome of saving them. */
/** Loads and saves the profile via /api/users. */
export default function Onboarding() {
  const [profile, setProfile] = useState<UserProfile>({ name: "", interests: [], style: "short" });
  const [state, setState] = useState<"loading" | "guest" | "ready" | "saving" | "error">("loading"),
    [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    fetch("/api/users", { cache: "no-store" })
      .then(async (r) => {
        if (!active) return;
        if (r.status === 401) {
          setState("guest");
          return;
        }
        if (!r.ok) throw Error();
        const d = await r.json();
        if (active) {
          setProfile(d.profile ?? { name: d.name, interests: [], style: "short" });
          setState("ready");
        }
      })
      .catch(() => {
        if (active) {
          setState("error");
          setMessage("Couldn’t load your preferences.");
        }
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <main className="mx-auto w-full max-w-md space-y-5 p-6">
      <h1 className="text-3xl font-bold">Learning preferences</h1>
      {state === "loading" ? (
        <p>Loading…</p>
      ) : state === "error" ? (
        <button className="btn btn-secondary" onClick={() => window.location.reload()}>
          Retry loading preferences
        </button>
      ) : state === "guest" ? (
        <Link href="/sign-in" className="btn btn-primary">
          Sign in or create an account
        </Link>
      ) : (
        <form
          className="space-y-5"
          onChange={() => setMessage("")}
          onSubmit={async (e) => {
            e.preventDefault();
            if (!profile.interests.length) {
              setMessage("Choose at least one interest.");
              return;
            }
            setState("saving");
            setMessage("");
            try {
              const r = await fetch("/api/users", {
                method: "POST",
                headers: { "content-type": "application/json", "x-clueless-account": "1" },
                body: JSON.stringify(profile),
              });
              const data = await r.json();
              if (r.ok) setProfile(data.profile);
              setMessage(r.ok ? "Preferences saved." : data.error?.message || "Couldn’t save your preferences.");
            } catch {
              setMessage("Connection unavailable.");
            } finally {
              setState("ready");
            }
          }}
        >
          <label className="block">
            Preferred name
            <input
              className="block w-full border p-2"
              disabled={state === "saving"}
              required
              maxLength={80}
              value={profile.name}
              onChange={(e) => setProfile({ ...profile, name: e.target.value })}
            />
          </label>
          <fieldset disabled={state === "saving"}>
            <legend>What interests you?</legend>
            {["football", "music", "gaming", "cooking", "art", "science"].map((i) => (
              <label key={i} className="mr-3 inline-flex gap-1">
                <input
                  type="checkbox"
                  checked={profile.interests.includes(i)}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      interests: e.target.checked
                        ? [...profile.interests, i]
                        : profile.interests.filter((v) => v !== i),
                    })
                  }
                />
                {i}
              </label>
            ))}
          </fieldset>
          <label className="block">
            Preferred explanation style
            <select
              disabled={state === "saving"}
              className="block border p-2"
              value={profile.style}
              onChange={(e) => setProfile({ ...profile, style: e.target.value as UserProfile["style"] })}
            >
              {["short", "step-by-step", "examples"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <button className="btn btn-primary" disabled={state === "saving"}>
            Save preferences
          </button>
        </form>
      )}
      <p role="status">{message}</p>
      <Link href="/" className="underline">
        Choose a lecture
      </Link>
    </main>
  );
}
