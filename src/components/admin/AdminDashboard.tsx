"use client";

// Admin dashboard: loads /api/admin and shows usage numbers, feedback and contact messages.

import Link from "next/link";
import { useEffect, useState } from "react";
import type { AdminOverview } from "@/lib/admin/stats";

const TOPICS: Record<string, string> = {
  bug: "Something isn't working",
  voice: "Microphone or voice",
  account: "Account or sign-in",
  question: "Question",
  other: "Other",
};

const pct = (n: number) => `${Math.round(n * 100)}%`;
const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function Stat({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div className="border-t-2 border-ink pt-3">
      <p className="text-3xl font-extrabold tabular-nums">{value.toLocaleString()}</p>
      <p className="text-sm font-semibold">{label}</p>
      {note && <p className="text-xs text-zinc-500">{note}</p>}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="border-t border-rule py-4 text-sm text-zinc-500">{children}</p>;
}

/** Read-only overview for admins: usage, where the class struggles, and contact messages. */
export default function AdminDashboard() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "denied" | "error">("loading");

  async function load() {
    try {
      const response = await fetch("/api/admin", { cache: "no-store" });
      if (response.status === 404) return setState("denied");
      if (!response.ok) return setState("error");
      setData(await response.json());
      setState("ok");
    } catch {
      setState("error");
    }
  }
  useEffect(() => {
    // Admin data is per-request and private, so it's fetched in the browser with the login cookie.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, []);

  if (state === "loading") return <p className="text-zinc-500">Loading…</p>;
  if (state === "denied") {
    return (
      <div className="flex flex-col gap-3">
        <h1 className="text-3xl font-extrabold tracking-tight">This page isn&apos;t available</h1>
        <p className="text-zinc-600">It&apos;s only for Clueless admins. Sign in with an admin account to see it.</p>
        <Link href="/sign-in" className="btn btn-secondary min-h-11 self-start">
          Sign in
        </Link>
      </div>
    );
  }
  if (state === "error" || !data) {
    return (
      <div className="flex flex-col gap-3">
        <h1 className="text-3xl font-extrabold tracking-tight">Admin</h1>
        <p className="text-pen">Admin data is unavailable right now. Check the database connection and try again.</p>
        <button type="button" onClick={() => void load()} className="btn btn-secondary min-h-11 self-start">
          Try again
        </button>
      </div>
    );
  }

  const u = data.usage;
  return (
    <div className="flex flex-col gap-12">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Admin</h1>
          <p className="mt-1 text-sm text-zinc-500">
            Read-only. Updated {when(data.generatedAt)}. Signed-out practice isn&apos;t saved, so it isn&apos;t counted
            here.
          </p>
        </div>
        <button type="button" onClick={() => void load()} className="btn btn-secondary min-h-11">
          Refresh
        </button>
      </header>

      <section aria-labelledby="usage-heading">
        <h2 id="usage-heading" className="mb-4 text-xl font-extrabold tracking-tight">
          Usage
        </h2>
        <div className="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4">
          <Stat label="Accounts" value={u.accounts} note={`${u.newAccountsWeek} new this week`} />
          <Stat label="Practice sessions" value={u.sessions} note={`${u.sessionsWeek} this week`} />
          <Stat label="Active learners" value={u.activeLearnersWeek} note="this week" />
          <Stat label="Lectures" value={u.lectures} note="study packs built" />
          <Stat label="Saved Ask AI chats" value={u.chats} note="signed-in users" />
          <Stat label="Contact messages" value={u.contactMessages} />
        </div>
      </section>

      <section aria-labelledby="gaps-heading">
        <h2 id="gaps-heading" className="text-xl font-extrabold tracking-tight">
          Where the class struggles
        </h2>
        <p className="mt-1 mb-4 text-sm text-zinc-500">Last {data.windowDays} days, lowest average score first.</p>
        {data.weakestIdeas.length === 0 ? (
          <Empty>No saved practice yet.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] border-t-2 border-ink text-sm">
              <thead>
                <tr className="border-b border-rule text-left text-zinc-500">
                  <th className="py-2 pe-3 font-semibold">Idea</th>
                  <th className="py-2 pe-3 font-semibold">Lecture</th>
                  <th className="py-2 pe-3 text-right font-semibold">Avg score</th>
                  <th className="py-2 pe-3 text-right font-semibold">Learners</th>
                  <th className="py-2 text-right font-semibold">Mistakes caught / missed</th>
                </tr>
              </thead>
              <tbody>
                {data.weakestIdeas.map((r) => (
                  <tr key={`${r.lecture}-${r.idea}`} className="border-b border-rule">
                    <td className="py-2.5 pe-3 font-semibold">{r.idea}</td>
                    <td className="py-2.5 pe-3 text-zinc-600">{r.lecture}</td>
                    <td
                      className={`py-2.5 pe-3 text-right tabular-nums ${r.averageScore < 0.4 ? "font-bold text-pen" : ""}`}
                    >
                      {pct(r.averageScore)}
                    </td>
                    <td className="py-2.5 pe-3 text-right tabular-nums">{r.learners}</td>
                    <td className="py-2.5 text-right tabular-nums">
                      {r.caught} / {r.fellFor}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-10 lg:grid-cols-2">
        <section aria-labelledby="missed-heading">
          <h2 id="missed-heading" className="mb-4 text-xl font-extrabold tracking-tight">
            Facts students leave out most
          </h2>
          {data.mostMissedFacts.length === 0 ? (
            <Empty>Nothing missed yet.</Empty>
          ) : (
            <ol className="border-t-2 border-ink">
              {data.mostMissedFacts.map((r, i) => (
                <li key={i} className="flex gap-3 border-b border-rule py-3 text-sm">
                  <span className="w-10 shrink-0 text-right font-bold tabular-nums">{r.times}×</span>
                  <span>
                    {r.fact}
                    <span className="block text-xs text-zinc-500">
                      {r.idea}, {r.lecture}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section aria-labelledby="fooled-heading">
          <h2 id="fooled-heading" className="mb-4 text-xl font-extrabold tracking-tight">
            Planted mistakes students fell for
          </h2>
          {data.mistakesThatFooledStudents.length === 0 ? (
            <Empty>Nobody has fallen for a planted mistake yet.</Empty>
          ) : (
            <ol className="border-t-2 border-ink">
              {data.mistakesThatFooledStudents.map((r, i) => (
                <li key={i} className="flex gap-3 border-b border-rule py-3 text-sm">
                  <span className="w-10 shrink-0 text-right font-bold text-pen tabular-nums">{r.times}×</span>
                  <span>
                    &ldquo;{r.mistake}&rdquo;
                    <span className="block text-xs text-zinc-500">
                      {r.idea}, {r.lecture}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <section aria-labelledby="contact-heading">
        <h2 id="contact-heading" className="text-xl font-extrabold tracking-tight">
          Contact messages
        </h2>
        <p className="mt-1 mb-4 text-sm text-zinc-500">Newest first, up to 50. Reply from your own email.</p>
        {data.contactMessages.length === 0 ? (
          <Empty>No messages yet.</Empty>
        ) : (
          <ul className="border-t-2 border-ink">
            {data.contactMessages.map((m) => (
              <li key={m.id} className="border-b border-rule py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
                  <span className="font-bold">{TOPICS[m.topic] ?? m.topic}</span>
                  <time dateTime={m.receivedAt} className="text-zinc-500">
                    {when(m.receivedAt)}
                  </time>
                </div>
                <p className="mt-2 whitespace-pre-wrap">{m.message}</p>
                <p className="mt-2 text-sm text-zinc-600">
                  {m.name ? `${m.name}, ` : ""}
                  <a href={`mailto:${m.email}`} className="font-semibold text-ink underline underline-offset-2">
                    {m.email}
                  </a>
                  {m.page && <> on {m.page}</>}
                  {m.fromAccount && <span className="text-zinc-500"> (signed in)</span>}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
