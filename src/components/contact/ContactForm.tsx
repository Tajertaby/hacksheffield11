"use client";

// The contact form, prefilled with the signed-in user's name and email.

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useAccount } from "@/lib/client/account";

const TOPICS = [
  { value: "bug", label: "Something isn't working" },
  { value: "voice", label: "Microphone or voice problem" },
  { value: "account", label: "Account or sign-in" },
  { value: "question", label: "A question about Clueless" },
  { value: "other", label: "Something else" },
];

/** Sends a report to /api/contact and shows a confirmation. */
export default function ContactForm() {
  const from = useSearchParams().get("from") ?? "";
  const profile = useAccount();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function send(form: HTMLFormElement) {
    const data = Object.fromEntries(new FormData(form));
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(data),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error?.message ?? "We couldn't send your message.");
      setSentTo(String(data.email));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't reach the server.");
    } finally {
      setBusy(false);
    }
  }

  if (sentTo) {
    return (
      <div role="status" className="card p-6">
        <p className="text-lg font-bold">Message sent</p>
        <p className="mt-1 text-zinc-600">
          Thanks. The team will read it and reply to <strong className="text-ink">{sentTo}</strong> if we need more
          detail.
        </p>
      </div>
    );
  }

  return (
    <form
      // Re-mount once the account loads so its name and email can prefill the fields.
      key={profile ? "signed-in" : "signed-out"}
      className="card flex flex-col gap-5 p-6"
      onSubmit={(e) => {
        e.preventDefault();
        void send(e.currentTarget);
      }}
    >
      <label className="field">
        What is this about?
        <select name="topic" required defaultValue="bug" className="input">
          {TOPICS.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        What happened?
        <textarea
          name="message"
          required
          minLength={10}
          maxLength={4000}
          rows={6}
          className="input resize-y"
          placeholder="For example: I pressed the mic button on the teach page and nothing was recorded."
        />
      </label>
      <label className="field">
        Which page were you on? <span className="font-normal text-zinc-500">(optional)</span>
        <input name="page" defaultValue={from} maxLength={200} className="input" placeholder="e.g. /teach" />
      </label>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="field">
          Your name <span className="font-normal text-zinc-500">(optional)</span>
          <input
            name="name"
            autoComplete="name"
            maxLength={80}
            defaultValue={profile?.fullName ?? ""}
            className="input"
          />
        </label>
        <label className="field">
          Email for our reply
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            maxLength={254}
            defaultValue={profile?.email ?? ""}
            className="input"
          />
        </label>
      </div>
      {/* Hidden from people; bots fill it in. */}
      <div aria-hidden className="absolute -left-[9999px]">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {error && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-pen">
          {error}
        </p>
      )}
      <button className="btn btn-primary min-h-11 self-start" disabled={busy}>
        {busy ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}
