"use client";

// Mastery over time for this student and lecture, from the daily_mastery aggregate.

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Progress } from "@/lib/db/progress";

const HEIGHT = 180;
const PAD = { top: 12, right: 44, bottom: 24, left: 36 };
// Status thresholds from masteryStatus(), so the gridlines line up with red / yellow / green.
const GRID = [0, 0.4, 0.75, 1];

const dayLabel = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const pct = (v: number) => `${Math.round(v * 100)}%`;

/** A small line chart with an accessible table behind it. */
export default function ProgressChart({ progress }: { progress: Progress }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const days = progress.days;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const innerW = Math.max(0, width - PAD.left - PAD.right);
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (days.length > 1 ? (i / (days.length - 1)) * innerW : innerW / 2);
  const y = (v: number) => PAD.top + (1 - v) * innerH;
  const path = days.map((d, i) => `${i ? "L" : "M"}${x(i)},${y(d.mastery)}`).join("");
  // The same line closed down to the baseline, filled with a fading sage wash.
  const area = days.length > 1 ? `${path}L${x(days.length - 1)},${PAD.top + innerH}L${x(0)},${PAD.top + innerH}Z` : "";
  const last = days.length - 1;
  const first = days[0];
  const change = days[last].mastery - first.mastery;
  const labelled = [...new Set([0, Math.floor(last / 2), last])];

  function onPointerMove(e: PointerEvent<SVGSVGElement>) {
    const left = e.currentTarget.getBoundingClientRect().left;
    const i = Math.round(((e.clientX - left - PAD.left) / (innerW || 1)) * last);
    setActive(Math.min(last, Math.max(0, i)));
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const step = e.key === "ArrowLeft" ? -1 : 1;
    setActive((a) => Math.min(last, Math.max(0, (a ?? last) + step)));
  }

  const a = active === null ? null : days[active];
  const tipLeft = active === null ? 0 : Math.min(Math.max(x(active) - 96, 0), Math.max(0, width - 192));

  return (
    <section className="mb-6 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800" aria-label="Progress">
      <h2 className="font-semibold">Your understanding over time</h2>
      <p className="mt-1 text-sm text-zinc-500">
        {pct(days[last].mastery)} now, {change >= 0 ? "up" : "down"} {Math.round(Math.abs(change) * 100)} points since{" "}
        {dayLabel(first.day)}, over {days.length} days of practice.
      </p>

      <div
        ref={ref}
        className="relative mt-3 rounded-lg outline-offset-2 focus-visible:outline-2 focus-visible:outline-zinc-500"
        tabIndex={0}
        role="img"
        aria-label={`Overall understanding by day, from ${pct(first.mastery)} on ${dayLabel(first.day)} to ${pct(days[last].mastery)} on ${dayLabel(days[last].day)}. Use the left and right arrow keys to read each day.`}
        onKeyDown={onKeyDown}
        onFocus={() => setActive((v) => v ?? last)}
        onBlur={() => setActive(null)}
      >
        {width > 0 && (
          <svg
            width={width}
            height={HEIGHT}
            className="block touch-none"
            onPointerMove={onPointerMove}
            onPointerLeave={() => setActive(null)}
            aria-hidden
          >
            <defs>
              <linearGradient id="progress-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4a7c59" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#4a7c59" stopOpacity="0" />
              </linearGradient>
            </defs>
            {GRID.map((g) => (
              <g key={g}>
                <line
                  x1={PAD.left}
                  x2={width - PAD.right}
                  y1={y(g)}
                  y2={y(g)}
                  className="stroke-zinc-200 dark:stroke-zinc-800"
                  strokeWidth={1}
                />
                <text
                  x={PAD.left - 6}
                  y={y(g)}
                  textAnchor="end"
                  dominantBaseline="middle"
                  className="fill-zinc-500 text-[11px]"
                >
                  {pct(g)}
                </text>
              </g>
            ))}
            {labelled.map((i) => (
              <text
                key={i}
                x={x(i)}
                y={HEIGHT - 6}
                textAnchor={i === 0 && days.length > 1 ? "start" : i === last && days.length > 1 ? "end" : "middle"}
                className="fill-zinc-500 text-[11px]"
              >
                {dayLabel(days[i].day)}
              </text>
            ))}

            {active !== null && (
              <line
                x1={x(active)}
                x2={x(active)}
                y1={PAD.top}
                y2={PAD.top + innerH}
                className="stroke-zinc-400 dark:stroke-zinc-600"
                strokeWidth={1}
              />
            )}

            {area && <path d={area} fill="url(#progress-area)" />}
            <path
              d={path}
              fill="none"
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
              className="stroke-forest"
            />
            {days.map((d, i) => (
              <circle
                key={d.day}
                cx={x(i)}
                cy={y(d.mastery)}
                r={i === active ? 5 : 4}
                strokeWidth={2}
                className="fill-forest stroke-white"
              />
            ))}
            <text
              x={x(last) + 8}
              y={y(days[last].mastery)}
              dominantBaseline="middle"
              className="fill-zinc-900 text-xs font-semibold dark:fill-zinc-100"
            >
              {pct(days[last].mastery)}
            </text>
          </svg>
        )}

        {a && (
          <div
            className="pointer-events-none absolute w-48 rounded-xl border border-zinc-200 bg-white p-2 text-xs shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
            // Keep the tooltip off the point it describes.
            style={{ left: tipLeft, ...(a.mastery > 0.5 ? { bottom: PAD.bottom } : { top: 0 }) }}
            aria-live="polite"
          >
            <p className="font-medium">
              {dayLabel(a.day)}: {pct(a.mastery)}
            </p>
            <ul className="mt-1 text-zinc-600 dark:text-zinc-400">
              {a.concepts.map((c) => (
                <li key={c.conceptId} className="flex justify-between gap-2">
                  <span className="truncate">{c.name}</span>
                  <span className="tabular-nums">{pct(c.mastery)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-zinc-500">Show as a table</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left tabular-nums">
            <thead className="text-zinc-500">
              <tr>
                <th className="py-1 pr-3 font-medium">Day</th>
                <th className="py-1 pr-3 font-medium">Overall</th>
                {days[0].concepts.map((c) => (
                  <th key={c.conceptId} className="py-1 pr-3 font-medium">
                    {c.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.day} className="border-t border-zinc-200 dark:border-zinc-800">
                  <td className="py-1 pr-3">{dayLabel(d.day)}</td>
                  <td className="py-1 pr-3">{pct(d.mastery)}</td>
                  {d.concepts.map((c) => (
                    <td key={c.conceptId} className="py-1 pr-3">
                      {pct(c.mastery)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
