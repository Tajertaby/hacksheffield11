"use client";

// Sign in, create an account, and the account page once signed in (profile, username and password
// changes, recent practice).

/** Sign-in and profile settings for the current account. */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { accountChanged, displayName, initials, readAccount, type AccountView } from "@/lib/client/account";
import { COUNTRIES, DEFAULT_COUNTRY, flag, toE164 } from "@/lib/client/countries";

/** Display the signed-in profile or the sign-in and registration forms. */
/** Switches between the sign-in form, the sign-up form and the account view. */
export default function SignInPage() {
  const [view, setView] = useState<AccountView | null>(null);
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);
  const [newAccount, setNewAccount] = useState(false);
  useEffect(() => {
    let active = true;
    const auth0Result = new URLSearchParams(window.location.search).get("auth0");
    if (auth0Result) {
      // Shown once: drop the flag from the address bar.
      window.history.replaceState(null, "", window.location.pathname);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (auth0Result === "created") setNewAccount(true);
      else
        setError(
          auth0Result === "unavailable"
            ? "Auth0 signed you in, but accounts are unavailable right now. Please try again."
            : "Auth0 sign-in didn’t complete. Please try again.",
        );
    }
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
        body: JSON.stringify({
          action,
          username: form?.get("username"),
          password: form?.get("password"),
          ...(action === "register" && {
            email: form?.get("email"),
            fullName: form?.get("fullName"),
            phone: toE164(String(form?.get("country") ?? ""), String(form?.get("phone") ?? "")),
          }),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message);
      const updated = await readAccount();
      if (action !== "logout" && !updated.account)
        throw new Error("Allow cookies and use HTTPS or localhost to sign in.");
      setView(updated);
      setRegister(false);
      accountChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn’t reach the server.");
    } finally {
      setBusy(false);
    }
  }

  // Remove one practice from "Recent practice" (and its points), after the learner confirms.
  async function removePractice(session: { id: string; title: string }) {
    if (!window.confirm(`Remove this "${session.title}" practice from your history? Its points go too.`)) return;
    setRemoving(session.id);
    setError("");
    try {
      const response = await fetch(`/api/account?sessionId=${encodeURIComponent(session.id)}`, {
        method: "DELETE",
        headers: { "x-clueless-account": "1" },
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error?.message ?? "Couldn’t remove it.");
      }
      setView((v) => (v ? { ...v, history: v.history?.filter((s) => s.id !== session.id) } : v));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn’t reach the server.");
    } finally {
      setRemoving(null);
    }
  }

  if (!view) {
    return (
      <main className="page flex justify-center">
        <p role="status" className="text-zinc-500">
          Loading…
        </p>
      </main>
    );
  }

  const account = view.account;
  if (account && !account.email) {
    return (
      <main className="page max-w-md">
        <form
          className="card space-y-4 p-6"
          onSubmit={async (event) => {
            event.preventDefault();
            const email = new FormData(event.currentTarget).get("email");
            setBusy(true);
            setError("");
            try {
              const response = await fetch("/api/account", {
                method: "POST",
                headers: { "content-type": "application/json", "x-clueless-account": "1" },
                body: JSON.stringify({ action: "add_email", email }),
              });
              const result = await response.json();
              if (!response.ok) throw new Error(result.error?.message || "Couldn’t save your email.");
              setView((v) => (v?.account ? { ...v, account: { ...v.account, email: result.email } } : v));
              accountChanged();
            } catch (err) {
              setError(err instanceof Error ? err.message : "Couldn’t reach the server.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <h1 className="text-2xl font-bold">Add your email</h1>
          <p>Enter an email address to finish your profile for {account.username}.</p>
          <label className="field">
            Email address
            <input
              className="input"
              type="email"
              name="email"
              required
              maxLength={254}
              autoComplete="email"
              disabled={busy}
            />
          </label>
          {error && <ErrorText>{error}</ErrorText>}
          <div className="flex gap-3">
            <button className="btn btn-primary" disabled={busy}>
              Save email
            </button>
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void submit("logout")}>
              Sign out
            </button>
          </div>
        </form>
      </main>
    );
  }
  if (account) {
    return (
      <main className="page flex max-w-3xl flex-col gap-6">
        {newAccount && (
          <p role="status" className="card p-4 text-sm text-zinc-700 dark:text-zinc-300">
            We made you a new account through Auth0. It starts empty: nothing from a deleted account comes back.
          </p>
        )}
        <section className="card flex flex-col gap-5 p-6 sm:flex-row sm:items-center">
          <span
            aria-hidden
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-ink text-xl font-bold text-white"
          >
            {initials(account)}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-2xl font-bold tracking-tight">Hi, {displayName(account)}</h1>
            <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm text-zinc-600 sm:grid-cols-[auto_1fr] dark:text-zinc-400">
              {account.fullName && (
                <>
                  <dt className="font-medium text-zinc-500">Name</dt>
                  <dd className="truncate">{account.fullName}</dd>
                </>
              )}
              <dt className="font-medium text-zinc-500">Username</dt>
              <dd className="flex min-w-0 flex-wrap items-baseline gap-x-3">
                <span className="[overflow-wrap:anywhere]">{account.username}</span>
                <ChangeUsername
                  current={account.username}
                  onChanged={(username) => {
                    setView((v) => (v?.account ? { ...v, account: { ...v.account, username } } : v));
                    accountChanged();
                  }}
                />
              </dd>
              <dt className="font-medium text-zinc-500">Email</dt>
              <dd className="min-w-0 [overflow-wrap:anywhere]">{account.email}</dd>
              {account.phone && (
                <>
                  <dt className="font-medium text-zinc-500">Phone</dt>
                  <dd className="truncate">{account.phone}</dd>
                </>
              )}
            </dl>
          </div>
          <div className="flex gap-2 sm:flex-col">
            <Link href="/" className="btn btn-primary">
              Choose a lecture
            </Link>
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void submit("logout")}>
              Sign out
            </button>
          </div>
        </section>

        <Link href="/onboarding" className="font-semibold underline">
          Learning preferences
        </Link>
        {view.teachingAssistant && (
          <Link href="/ta" className="font-semibold underline">
            Teaching assistant reviews
          </Link>
        )}
        <section aria-labelledby="recent-heading" className="flex flex-col gap-3">
          <h2 id="recent-heading" className="text-lg font-semibold">
            Recent practice
          </h2>
          {view.history?.length ? (
            <ul className="card divide-y divide-zinc-200 dark:divide-zinc-800">
              {view.history.map((s) => {
                const day = new Date(s.date).toLocaleDateString(undefined, { day: "numeric", month: "short" });
                return (
                  <li key={s.id} className="flex items-center">
                    <Link
                      className="flex min-w-0 flex-1 items-center justify-between gap-3 py-4 ps-5 pe-2 hover:bg-zinc-50/60"
                      href={`/report/${encodeURIComponent(s.id)}`}
                    >
                      <span className="min-w-0 font-medium break-words">{s.title}</span>
                      <time dateTime={s.date} className="shrink-0 text-sm text-zinc-500">
                        {day}
                      </time>
                    </Link>
                    <button
                      type="button"
                      onClick={() => void removePractice(s)}
                      disabled={removing === s.id}
                      aria-label={`Remove ${s.title} practice from ${day}`}
                      className="btn btn-ghost me-2 min-h-11 shrink-0 px-3 text-sm hover:text-pen"
                    >
                      {removing === s.id ? "Removing…" : "Remove"}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="card p-5 text-sm text-zinc-600 dark:text-zinc-400">
              Your online sessions will appear here once you start practising.
            </p>
          )}
        </section>
        {account.hasPassword !== false && <ChangePassword />}
        <p className="text-sm text-zinc-600">
          Want a copy of your data, or to delete your account?{" "}
          <Link href="/privacy" className="font-semibold text-ink underline underline-offset-2">
            Manage your data
          </Link>
          .
        </p>
        {error && <ErrorText>{error}</ErrorText>}
      </main>
    );
  }

  return (
    <main className="page flex max-w-md flex-col items-center gap-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <h1 className="text-2xl font-bold tracking-tight">{register ? "Create your account" : "Welcome back"}</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {register
            ? "Save your practice history and revisit your reports on any device."
            : "Sign in to see your practice history and reports."}
        </p>
      </div>
      {view.auth0 && (
        <div className="flex w-full flex-col gap-3">
          {/* A plain link, not next/link: prefetching it would start a login. prompt=login makes Auth0
              show its sign-in page every time, so after signing out or deleting an account you pick
              an account instead of being let straight back in. */}
          <a href="/auth/login?prompt=login" className="btn btn-secondary w-full">
            Continue with Auth0
          </a>
          <p className="text-center text-xs text-zinc-500">Google and other sign-in options, through Auth0.</p>
          <p className="flex items-center gap-3 text-xs text-zinc-500 uppercase before:h-px before:flex-1 before:bg-zinc-300 after:h-px after:flex-1 after:bg-zinc-300 dark:before:bg-zinc-700 dark:after:bg-zinc-700">
            or
          </p>
        </div>
      )}
      <form
        key={register ? "register" : "login"}
        className="card flex w-full flex-col gap-4 p-6"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(register ? "register" : "login", new FormData(e.currentTarget));
        }}
      >
        {register && (
          <>
            <label className="field">
              Full name
              <input className="input" required name="fullName" autoComplete="name" maxLength={80} />
            </label>
            <label className="field">
              Email
              <input
                className="input"
                required
                type="email"
                name="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={254}
              />
            </label>
            <fieldset className="field min-w-0">
              <legend className="mb-1.5">Phone number</legend>
              <div className="flex gap-2">
                <label className="sr-only" htmlFor="country">
                  Country code
                </label>
                <select
                  id="country"
                  name="country"
                  defaultValue={DEFAULT_COUNTRY}
                  autoComplete="tel-country-code"
                  className="input w-32 shrink-0 px-2"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.iso} value={c.iso}>
                      {flag(c.iso)} +{c.dial} {c.name}
                    </option>
                  ))}
                </select>
                <label className="sr-only" htmlFor="phone">
                  Phone number
                </label>
                <input
                  id="phone"
                  className="input min-w-0 flex-1"
                  required
                  type="tel"
                  name="phone"
                  autoComplete="tel-national"
                  inputMode="tel"
                  placeholder="7700 900123"
                  maxLength={20}
                  pattern="[0-9 \(\)+.\-]{6,20}"
                />
              </div>
            </fieldset>
          </>
        )}
        <label className="field">
          {register ? "Username" : "Username or email"}
          <input
            className="input"
            required
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            name="username"
            minLength={3}
            maxLength={register ? 32 : 254}
            pattern={register ? "[A-Za-z0-9_\\-]+" : undefined}
            aria-describedby={register ? "username-hint" : undefined}
          />
          {register && (
            <span id="username-hint" className="text-xs font-normal text-zinc-500">
              3–32 letters, numbers, underscores or hyphens. Shown in the header when you’re signed in.
            </span>
          )}
        </label>
        <label className="field">
          Password
          <input
            className="input"
            required
            type="password"
            name="password"
            autoComplete={register ? "new-password" : "current-password"}
            minLength={register ? 12 : 1}
            maxLength={128}
            aria-describedby={register ? "password-hint" : undefined}
          />
          {register && (
            <span id="password-hint" className="text-xs font-normal text-zinc-500">
              At least 12 characters.
            </span>
          )}
        </label>
        {error && <ErrorText>{error}</ErrorText>}
        <button disabled={busy} className="btn btn-primary mt-1 w-full">
          {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
        </button>
      </form>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {register ? "Already have an account?" : "New to Clueless?"}{" "}
        <button
          type="button"
          disabled={busy}
          className="font-bold text-ink underline decoration-rule decoration-2 underline-offset-4 hover:decoration-ink"
          onClick={() => {
            setRegister(!register);
            setError("");
          }}
        >
          {register ? "Sign in" : "Create an account"}
        </button>
      </p>
      <p className="text-center text-xs text-zinc-500">
        You don’t need an account to practise. Signing in just keeps your history across devices.
      </p>
    </main>
  );
}

function ChangePassword() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function change(form: HTMLFormElement) {
    const data = new FormData(form);
    const newPassword = String(data.get("newPassword") ?? "");
    if (newPassword !== data.get("confirmPassword")) return setError("The new passwords don’t match.");
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/account", {
        method: "POST",
        headers: { "content-type": "application/json", "x-clueless-account": "1" },
        body: JSON.stringify({ action: "change_password", currentPassword: data.get("currentPassword"), newPassword }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message);
      form.reset();
      setOpen(false);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn’t reach the server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="password-heading" className="flex flex-col gap-3">
      <h2 id="password-heading" className="text-lg font-semibold">
        Password
      </h2>
      {done && (
        <p role="status" className="card p-4 text-sm text-zinc-700 dark:text-zinc-300">
          Password changed. Any other devices you were signed in on have been signed out.
        </p>
      )}
      {open ? (
        <form
          className="card flex flex-col gap-4 p-6"
          onSubmit={(e) => {
            e.preventDefault();
            void change(e.currentTarget);
          }}
        >
          <label className="field">
            Current password
            <input
              className="input"
              required
              type="password"
              name="currentPassword"
              autoComplete="current-password"
              maxLength={128}
            />
          </label>
          <label className="field">
            New password
            <input
              className="input"
              required
              type="password"
              name="newPassword"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              aria-describedby="new-password-hint"
            />
            <span id="new-password-hint" className="text-xs font-normal text-zinc-500">
              At least 12 characters.
            </span>
          </label>
          <label className="field">
            Confirm new password
            <input
              className="input"
              required
              type="password"
              name="confirmPassword"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
            />
          </label>
          {error && <ErrorText>{error}</ErrorText>}
          <div className="flex gap-2">
            <button disabled={busy} className="btn btn-primary">
              {busy ? "Please wait…" : "Change password"}
            </button>
            <button
              type="button"
              disabled={busy}
              className="btn btn-secondary"
              onClick={() => {
                setOpen(false);
                setError("");
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setOpen(true);
              setDone(false);
            }}
          >
            Change password
          </button>
        </div>
      )}
    </section>
  );
}

function ErrorText({ children }: { children: React.ReactNode }) {
  return (
    <p
      className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-300"
      role="alert"
    >
      {children}
    </p>
  );
}

function ChangeUsername({ current, onChanged }: { current: string; onChanged: (username: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  async function save(form: HTMLFormElement) {
    const username = String(new FormData(form).get("username") ?? "");
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/account", {
        method: "POST",
        headers: { "content-type": "application/json", "x-clueless-account": "1" },
        body: JSON.stringify({ action: "rename", username }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message);
      onChanged(result.username);
      dialog.current?.close();
      setMessage({ ok: true, text: `Your username is now ${result.username}.` });
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : "Couldn’t reach the server." });
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className="min-h-9 font-semibold text-ink underline underline-offset-4"
        aria-label="Edit username"
        aria-haspopup="dialog"
        onClick={() => {
          setMessage(null);
          if (input.current) input.current.value = current;
          dialog.current?.showModal();
          input.current?.select();
        }}
      >
        Edit
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="rename-heading"
        onCancel={(event) => {
          if (busy) event.preventDefault();
        }}
        className="card fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm p-6 text-ink shadow-xl backdrop:bg-black/40"
      >
        <h2 id="rename-heading" className="text-lg font-bold">
          Change username
        </h2>
        <form
          className="mt-4 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save(e.currentTarget);
          }}
        >
          <label className="field flex-1">
            New username
            <input
              className="input"
              name="username"
              required
              ref={input}
              disabled={busy}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              minLength={3}
              maxLength={32}
              pattern={"[A-Za-z0-9_\\-]+"}
              aria-describedby="rename-hint"
            />
          </label>
          <p id="rename-hint" className="text-sm text-zinc-600">
            Use 3–32 letters, numbers, underscores or hyphens.
          </p>
          {message && !message.ok && <ErrorText>{message.text}</ErrorText>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => dialog.current?.close()}>
              Cancel
            </button>
            <button className="btn btn-primary" disabled={busy}>
              {busy ? "Saving…" : "Save username"}
            </button>
          </div>
        </form>
      </dialog>
      <span role="status" className="sr-only">
        {message?.ok ? message.text : ""}
      </span>
    </>
  );
}
