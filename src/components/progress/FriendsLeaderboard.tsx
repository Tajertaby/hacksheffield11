"use client";

/** Compare graded practice with people the learner has chosen to connect with. */
import Link from "next/link";
import { useEffect, useState } from "react";

interface Board {
  leaderboard: { username: string; points: number; rank: number; self: boolean }[];
  requests: { username: string; incoming: boolean }[];
}

/** Show points, invitations and accepted friends together on the Leaderboards page. */
export default function FriendsLeaderboard() {
  const [board, setBoard] = useState<Board | null>(null);
  const [guest, setGuest] = useState(false);
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      try {
        const res = await fetch("/api/friends", { cache: "no-store", signal: controller.signal });
        if (controller.signal.aborted) return;
        if (res.status === 401) {
          setGuest(true);
          setBoard(null);
          setLoadError("");
          return;
        }
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (!controller.signal.aborted) {
          setBoard(data);
          setGuest(false);
          setLoadError("");
        }
      } catch {
        if (!controller.signal.aborted) setLoadError("Couldn’t load the leaderboard.");
      }
    }
    void refresh();
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 30000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [revision]);
  async function update(action: "invite" | "accept" | "remove", name: string) {
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/friends", {
        method: "POST",
        headers: { "content-type": "application/json", "x-clueless-account": "1" },
        body: JSON.stringify({ action, username: name }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error?.message);
      if (action === "invite") setUsername("");
      setMessage(
        action === "invite" ? "Friend request sent." : action === "accept" ? "Friend added." : "Connection removed.",
      );
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Connection unavailable.");
    } finally {
      setRevision((n) => n + 1);
      setBusy(false);
    }
  }
  // The leaderboard is you plus your accepted friends.
  const friendCount = board ? board.leaderboard.filter((r) => !r.self).length : 0;
  return (
    <section aria-labelledby="friends-title" className="card space-y-4 p-5 sm:p-6">
      <h2 id="friends-title" className="text-xl font-bold">
        Friends leaderboard
      </h2>
      {guest ? (
        <p>
          <Link className="font-bold underline" href="/sign-in">
            Sign in
          </Link>{" "}
          to earn points and add friends.
        </p>
      ) : board ? (
        <>
          <p>Your best explanation of each concept earns up to 100 points. Improve that score to earn more.</p>
          <p className="font-semibold">
            You have {friendCount} {friendCount === 1 ? "friend" : "friends"}.
            {friendCount > 0 && <span className="font-normal text-zinc-600"> Tap a name to see their profile.</span>}
          </p>
          <table className="w-full text-left">
            <caption className="sr-only">Progression points for you and your friends</caption>
            <thead>
              <tr className="border-b border-rule text-sm">
                <th>Rank</th>
                <th>Learner</th>
                <th className="text-right">Points</th>
              </tr>
            </thead>
            <tbody>
              {board.leaderboard.map((row) => (
                <tr key={row.username} className="border-b border-rule">
                  <td>{row.rank}</td>
                  <td className="py-2 break-all">
                    <Link
                      href={`/friends/${encodeURIComponent(row.username)}`}
                      className="font-semibold underline decoration-rule underline-offset-4 hover:decoration-ink"
                    >
                      {row.username}
                    </Link>
                    {row.self ? " (you)" : ""}
                  </td>
                  <td className="text-right font-bold tabular-nums">{row.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void update("invite", username);
            }}
          >
            <label className="field min-w-0 flex-1">
              Friend’s username
              <input
                className="input min-w-0"
                required
                maxLength={32}
                autoCapitalize="none"
                spellCheck={false}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </label>
            <button className="btn btn-primary" disabled={busy || !username.trim()}>
              Send request
            </button>
          </form>
          {board.requests.map((r) => (
            <div key={r.username} className="flex flex-wrap items-center gap-3">
              <span>
                {r.incoming ? "Request from" : "Request sent to"} <strong>{r.username}</strong>
              </span>
              {r.incoming && (
                <button className="btn btn-secondary" disabled={busy} onClick={() => void update("accept", r.username)}>
                  Accept
                </button>
              )}
              <button className="btn btn-ghost" disabled={busy} onClick={() => void update("remove", r.username)}>
                {r.incoming ? "Decline" : "Cancel request"}
              </button>
            </div>
          ))}
          {board.leaderboard.length > 1 && (
            <details>
              <summary className="cursor-pointer font-semibold">
                Manage friends <span className="tabular-nums">({friendCount})</span>
              </summary>
              {board.leaderboard
                .filter((r) => !r.self)
                .map((r) => (
                  <button
                    key={r.username}
                    disabled={busy}
                    className="btn btn-ghost"
                    onClick={() => void update("remove", r.username)}
                  >
                    Remove {r.username}
                  </button>
                ))}
            </details>
          )}
        </>
      ) : (
        !loadError && <p>Loading leaderboard…</p>
      )}
      {loadError && (
        <p>
          {loadError}{" "}
          <button className="underline" onClick={() => setRevision((n) => n + 1)}>
            Retry
          </button>
        </p>
      )}
      <p role="status" className="empty:hidden">
        {message}
      </p>
    </section>
  );
}
