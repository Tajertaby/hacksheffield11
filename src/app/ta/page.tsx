"use client";

// The teaching assistant's review queue: paused turns to resolve, and the ideas the class is stuck
// on.

import { useState, useEffect } from "react";
import type { TraceRecord } from "@/lib/teaching/trace";
type Review = { id: string; title: string; concept: string; reason: string; turns: TraceRecord[] | null };
/** Lists pending reviews with their turn traces and a form to set the score and guidance. */
export default function ReviewQueue() {
  const [gaps, setGaps] = useState<{ title: string; concept: string; learners: number }[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]),
    [message, setMessage] = useState("Loading reviews…");
  useEffect(() => {
    let active = true;
    fetch("/api/escalations", { cache: "no-store" })
      .then(async (r) => {
        const data = await r.json();
        if (active) {
          setReviews(data.reviews ?? []);
          setGaps(data.gaps ?? []);
          setMessage(r.ok ? (data.reviews.length ? "" : "No pending reviews.") : data.error.message);
        }
      })
      .catch(() => {
        if (active) setMessage("Couldn’t load the queue.");
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <main className="page max-w-2xl">
      <h1 className="text-3xl font-bold">Teaching assistant reviews</h1>
      <p role="status">{message}</p>
      {gaps.length > 0 && (
        <section className="card my-4 p-5">
          <h2 className="font-semibold">Class gaps over the last 14 days</h2>
          <ul>
            {gaps.map((g) => (
              <li key={g.title + g.concept}>
                {g.title} · {g.concept} · {g.learners} {g.learners === 1 ? "learner" : "learners"}
              </li>
            ))}
          </ul>
        </section>
      )}
      {reviews.map((r) => (
        <form
          key={r.id}
          className="card my-4 space-y-3 p-5"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            try {
              const res = await fetch("/api/escalations/" + r.id + "/resolve", {
                method: "POST",
                headers: { "content-type": "application/json", "x-clueless-account": "1" },
                body: JSON.stringify({ score: Number(f.get("score")), guidance: f.get("guidance") }),
              });
              if (!res.ok) throw new Error((await res.json()).error.message);
              setReviews((v) => v.filter((x) => x.id !== r.id));
              setMessage("Resolution saved.");
            } catch (err) {
              setMessage(err instanceof Error ? err.message : "Couldn’t save.");
            }
          }}
        >
          <h2 className="font-semibold">
            {r.title} · {r.concept}
          </h2>
          <p>{r.reason}</p>
          <details>
            <summary>Review grading evidence</summary>
            {r.turns?.map((t) => (
              <p key={t.turnId}>
                Score {t.score} · {t.steps.map((s) => s.step).join(" → ")} ·{" "}
                {t.citations.map((c) => c.start + "–" + c.end + "s").join(", ")}
              </p>
            ))}
          </details>
          <label className="block">
            Reviewed score (0–1)
            <input className="block border" type="number" name="score" required min="0" max="1" step="any" />
          </label>
          <label className="block">
            Guidance for the learner
            <textarea className="block w-full border" name="guidance" maxLength={360} required />
          </label>
          <button className="btn btn-primary">Resolve review</button>
        </form>
      ))}
    </main>
  );
}
