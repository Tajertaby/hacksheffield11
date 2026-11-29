"use client";

// Points earned each day by you and your friends over the last two weeks, one line per person.
// The same numbers are in a table for screen readers, so the chart is never the only way in.
import { useEffect, useState } from "react";

interface Daily {
  days: string[];
  people: { username: string; self: boolean; points: number[] }[];
}

// Distinct line colours from the forest palette, yours first in deep forest green. Red and
// terracotta are left out: elsewhere in Clueless they mean a mistake.
const COLOURS = ["#1e3f2b", "#b7791f", "#4f7cac", "#6b4fa0", "#0e7c86", "#4a7c59", "#7a5230", "#5c6b5f"];

// A narrow drawing so labels stay readable when the chart shrinks to fit a phone.
const W = 420;
const H = 220;
const PAD = { top: 14, right: 14, bottom: 30, left: 34 };

const dayLabel = (iso: string) =>
  new Date(iso + "T00:00:00Z").toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });

/** Line chart of daily points for the signed-in learner and their friends. */
export default function DailyPointsChart() {
  const [data, setData] = useState<Daily | null>(null);
  const [state, setState] = useState<"loading" | "guest" | "ok" | "error">("loading");

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch("/api/friends/daily", { cache: "no-store", signal: controller.signal });
        if (controller.signal.aborted) return;
        if (res.status === 401) return setState("guest");
        if (!res.ok) throw new Error();
        setData(await res.json());
        setState("ok");
      } catch {
        if (!controller.signal.aborted) setState("error");
      }
    }
    void load();
    // Same rhythm as the leaderboard, and only while the tab is visible.
    const timer = setInterval(() => !document.hidden && void load(), 30000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, []);

  if (state === "guest") return null; // the leaderboard above already asks them to sign in
  if (state === "loading") return <p className="text-zinc-500">Loading daily points…</p>;
  if (state === "error" || !data) return <p className="text-zinc-600">Couldn’t load daily points.</p>;

  const max = Math.max(10, ...data.people.flatMap((p) => p.points));
  const step = (W - PAD.left - PAD.right) / Math.max(1, data.days.length - 1);
  const x = (i: number) => PAD.left + i * step;
  const y = (v: number) => PAD.top + (H - PAD.top - PAD.bottom) * (1 - v / max);
  const ticks = [0, Math.round(max / 2), max];
  const anyPoints = data.people.some((p) => p.points.some((v) => v > 0));

  return (
    <section aria-labelledby="daily-heading" className="card space-y-4 p-5 sm:p-6">
      <div>
        <h2 id="daily-heading" className="text-xl font-bold">
          Points day by day
        </h2>
        <p className="text-sm text-zinc-600">What each of you earned on each of the last two weeks.</p>
      </div>
      {!anyPoints && (
        <p className="text-sm text-zinc-600">
          No points in the last two weeks yet. Teach a lecture to put your first one on the chart.
        </p>
      )}
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-labelledby="daily-heading">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="#dce3d5" strokeWidth="1" />
            <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end" fontSize="12" fill="#5c6b5f">
              {t}
            </text>
          </g>
        ))}
        {data.days.map((d, i) => {
          // Every third day, counting back from today so today is always labelled.
          const last = data.days.length - 1;
          if ((last - i) % 3 !== 0) return null;
          return (
            <text key={d} x={x(i)} y={H - 8} textAnchor={i === last ? "end" : "middle"} fontSize="12" fill="#5c6b5f">
              {i === last ? "Today" : dayLabel(d)}
            </text>
          );
        })}
        {data.people.map((p, n) => {
          const colour = COLOURS[n % COLOURS.length];
          const path = p.points.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join(" ");
          return (
            <g key={p.username}>
              <path d={path} fill="none" stroke={colour} strokeWidth={p.self ? 3.5 : 2} strokeLinejoin="round" />
              {p.points.map((v, i) =>
                v > 0 ? <circle key={i} cx={x(i)} cy={y(v)} r={p.self ? 4 : 3} fill={colour} /> : null,
              )}
            </g>
          );
        })}
      </svg>
      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm" aria-label="Who's who on the chart">
        {data.people.map((p, n) => (
          <li key={p.username} className="flex items-center gap-2">
            <span
              aria-hidden
              className="inline-block h-1 w-6 rounded-full"
              style={{ backgroundColor: COLOURS[n % COLOURS.length], height: p.self ? 5 : 3 }}
            />
            <span className={p.self ? "font-bold" : ""}>{p.self ? `${p.username} (you)` : p.username}</span>
          </li>
        ))}
      </ul>
      <table className="sr-only">
        <caption>Points earned each day</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            {data.people.map((p) => (
              <th key={p.username} scope="col">
                {p.username}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.days.map((d, i) => (
            <tr key={d}>
              <th scope="row">{dayLabel(d)}</th>
              {data.people.map((p) => (
                <td key={p.username}>{p.points[i]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
