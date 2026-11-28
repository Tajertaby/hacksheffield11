"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type AccountView = { account: { username: string } | null; history?: { id: string; title: string; date: string }[] };

async function readAccount(): Promise<AccountView> {
  const response = await fetch("/api/account", { cache: "no-store" });
  if (!response.ok) throw new Error("We couldn’t load your account. Please try again.");
  return response.json();
}

export default function SignInPage() {
  const [view, setView] = useState<AccountView | null>(null);
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    readAccount()
      .then((data) => {
        if (active) setView(data);
      })
      .catch((err) => {
        if (active) {
          setView({ account: null });
          setError(err.message);
        }
      });
    return () => {
      active = false;
    };
  }, []);
  async function submit(action: "login" | "register" | "logout", form?: FormData) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/account", {
        method: "POST",
        headers: { "content-type": "application/json", "x-clueless-account": "1" },
        body: JSON.stringify({ action, username: form?.get("username"), password: form?.get("password") }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      const updated = await readAccount();
      if (action !== "logout" && !updated.account)
        throw new Error("Allow cookies and use HTTPS or localhost to sign in.");
      setView(updated);
      setRegister(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn’t reach the server.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-5 p-6">
      <Link href="/" className="text-sm underline">
        ← Clueless
      </Link>
      <h1 className="text-3xl font-bold">
        {view?.account ? "Your account" : register ? "Create an account" : "Sign in"}
      </h1>
      {!view ? (
        <p role="status">Loading…</p>
      ) : view.account ? (
        <>
          <p>
            Signed in as <strong>{view.account.username}</strong>
          </p>
          <Link
            href="/"
            className="rounded-lg bg-black px-4 py-3 text-center font-medium text-white dark:bg-white dark:text-black"
          >
            Choose a lecture
          </Link>
          <section>
            <h2 className="mb-2 font-semibold">Recent practice</h2>
            {view.history?.length ? (
              <ul className="divide-y">
                {view.history.map((s) => (
                  <li key={s.id}>
                    <Link
                      className="flex justify-between gap-3 py-3 underline"
                      href={`/report/${encodeURIComponent(s.id)}`}
                    >
                      {s.title}
                      <time dateTime={s.date}>{new Date(s.date).toLocaleDateString()}</time>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Your online sessions will appear here once you start practising.</p>
            )}
          </section>
          <button
            type="button"
            className="self-start text-sm underline"
            disabled={busy}
            onClick={() => void submit("logout")}
          >
            Sign out
          </button>
        </>
      ) : (
        <>
          <p className="text-sm">Save your online practice history and revisit your reports across devices.</p>
          <form
            key={register ? "register" : "login"}
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void submit(register ? "register" : "login", new FormData(e.currentTarget));
            }}
          >
            <label className="flex flex-col gap-1 font-medium">
              Username
              <input
                className="rounded-lg border bg-transparent p-2"
                required
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                name="username"
                minLength={3}
                maxLength={32}
                pattern="[A-Za-z0-9_\-]+"
              />
            </label>
            {register && <p className="text-sm">Use 3–32 letters, numbers, underscores or hyphens.</p>}
            <label className="flex flex-col gap-1 font-medium">
              Password
              <input
                className="rounded-lg border bg-transparent p-2"
                required
                type="password"
                name="password"
                autoComplete={register ? "new-password" : "current-password"}
                minLength={register ? 12 : 1}
                maxLength={128}
              />
            </label>
            {register && <p className="text-sm">Use at least 12 characters.</p>}
            <button
              disabled={busy}
              className="rounded-lg bg-black px-4 py-3 font-medium text-white disabled:opacity-50 dark:bg-white dark:text-black"
            >
              {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
            </button>
          </form>
          <button
            disabled={busy}
            className="self-start text-sm underline"
            onClick={() => {
              setRegister(!register);
              setError("");
            }}
          >
            {register ? "Already have an account? Sign in" : "New to Clueless? Create an account"}
          </button>
        </>
      )}
      {error && (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
    </main>
  );
}
