"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { UserProfile } from "@/shared/contract";
export default function Onboarding() {
  const [profile, setProfile] = useState<UserProfile>({ name: "", interests: [], style: "short" });
  const [state, setState] = useState<"loading" | "guest" | "ready" | "saving">("loading"),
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
          setState("ready");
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
      ) : state === "guest" ? (
        <Link href="/sign-in" className="btn btn-primary">
          Sign in or create an account
        </Link>
      ) : (
        <form
          className="space-y-5"
          onSubmit={async (e) => {
            e.preventDefault();
            setState("saving");
            try {
              const r = await fetch("/api/users", {
                method: "POST",
                headers: { "content-type": "application/json", "x-clueless-account": "1" },
                body: JSON.stringify(profile),
              });
              setMessage(r.ok ? "Preferences saved." : "Couldn’t save. Enter a name and choose an interest.");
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
              required
              maxLength={80}
              value={profile.name}
              onChange={(e) => setProfile({ ...profile, name: e.target.value })}
            />
          </label>
          <fieldset>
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
