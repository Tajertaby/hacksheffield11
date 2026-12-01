"use client";

// Plays a visual explanation of one lecture idea: an animated whiteboard drawn scene by scene while
// Clueless narrates. Boxes are HTML (so they follow the text-size slider) laid out per scene; arrows
// are drawn in SVG between the boxes' measured edges. On narrow screens rows become columns.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { speak, speakLocally, stopSpeaking } from "@/lib/client/api";
import { fallbackPlan, type Scene, type VisualPlan } from "@/lib/visual/plan";
import type { StudyPack } from "@/shared/contract";
import type { VoiceKey } from "@/shared/voices";

type Point = { x: number; y: number };

const rem = () =>
  typeof window === "undefined" ? 16 : parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Column layouts on narrow stages; the same arrangement reads top to bottom. */
function isColumn(scene: Scene, narrow: boolean) {
  return scene.layout === "stack" || (narrow && scene.layout !== "focus") || (narrow && scene.items.length > 1);
}

/** Stage height in px for a scene, in rem so it grows with the reader's text size. */
function stageHeight(scene: Scene, narrow: boolean) {
  const r = rem();
  const n = scene.items.length;
  if (isColumn(scene, narrow)) return (n * 6.4 + 1.5) * r;
  if (scene.layout === "flow" && n > 4) return 23 * r;
  if (scene.layout === "cycle" || (scene.layout === "focus" && n > 1)) return 27 * r;
  return 17 * r;
}

/** Where each box's centre goes, in px, for a stage of width w and height h. */
function layout(scene: Scene, w: number, h: number, narrow: boolean): Point[] {
  const n = scene.items.length;
  if (isColumn(scene, narrow)) return scene.items.map((_, i) => ({ x: w / 2, y: (h * (i + 0.5)) / n }));
  if (scene.layout === "cycle") {
    const R = Math.min(w, h) * 0.36;
    return scene.items.map((_, i) => {
      const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
      return { x: w / 2 + R * Math.cos(a) * 1.25, y: h / 2 + R * Math.sin(a) };
    });
  }
  if (scene.layout === "focus") {
    if (n === 1) return [{ x: w / 2, y: h / 2 }];
    const R = Math.min(w * 0.34, h * 0.38);
    return scene.items.map((_, i) =>
      i === 0
        ? { x: w / 2, y: h / 2 }
        : (() => {
            const a = -Math.PI / 2 + (2 * Math.PI * (i - 1)) / (n - 1) + (n === 3 ? Math.PI / 2 : 0);
            return { x: w / 2 + R * Math.cos(a) * 1.15, y: h / 2 + R * Math.sin(a) };
          })(),
    );
  }
  // flow and compare: one row, or a snake over two rows when a flow has many steps.
  if (scene.layout === "flow" && n > 4) {
    const top = Math.ceil(n / 2);
    return scene.items.map((_, i) =>
      i < top ? { x: (w * (i + 1)) / (top + 1), y: h * 0.27 } : { x: (w * (n - i)) / (n - top + 1), y: h * 0.73 },
    );
  }
  return scene.items.map((_, i) => ({ x: (w * (i + 1)) / (n + 1), y: h / 2 }));
}

/** Box width in px for a scene's boxes. */
function boxWidth(scene: Scene, w: number, narrow: boolean, i: number) {
  const n = scene.items.length;
  if (isColumn(scene, narrow)) return Math.min(w * 0.86, 26 * rem());
  if (scene.layout === "focus") return i === 0 ? Math.min(w * 0.4, 17 * rem()) : Math.min(w * 0.27, 12 * rem());
  if (scene.layout === "cycle") return Math.min(w * 0.28, 11 * rem());
  const cols = scene.layout === "flow" && n > 4 ? Math.ceil(n / 2) : n;
  return Math.min(w / cols - 1.2 * rem(), 14 * rem());
}

/** A line from box a to box b that starts and stops at the boxes' edges, bending a little. */
function arrowPath(a: Point, b: Point, sa: { w: number; h: number }, sb: { w: number; h: number }, bend: number) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const edge = (s: { w: number; h: number }) =>
    Math.min(Math.abs(s.w / 2 / (dx || 1e-6)), Math.abs(s.h / 2 / (dy || 1e-6))) + 0.02;
  const t0 = Math.min(0.45, edge(sa));
  const t1 = Math.max(0.55, 1 - edge(sb));
  const x0 = a.x + dx * t0;
  const y0 = a.y + dy * t0;
  const x1 = a.x + dx * t1;
  const y1 = a.y + dy * t1;
  const len = Math.hypot(x1 - x0, y1 - y0) || 1;
  const cx = (x0 + x1) / 2 + (-(y1 - y0) / len) * bend;
  const cy = (y0 + y1) / 2 + ((x1 - x0) / len) * bend;
  return { d: `M${x0} ${y0} Q${cx} ${cy} ${x1} ${y1}`, mid: { x: (x0 + 2 * cx + x1) / 4, y: (y0 + 2 * cy + y1) / 4 } };
}

/** The whiteboard for one scene: boxes appear one by one, then the arrows draw in. */
function Stage({ scene, index }: { scene: Scene; index: number }) {
  const wrap = useRef<HTMLDivElement>(null);
  const boxes = useRef<(HTMLDivElement | null)[]>([]);
  const [width, setWidth] = useState(0);
  const [sizes, setSizes] = useState<{ w: number; h: number }[]>([]);
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    setWidth(el.clientWidth);
    return () => observer.disconnect();
  }, []);
  const narrow = width > 0 && width / rem() < 34;
  const height = stageHeight(scene, narrow);
  const points = width ? layout(scene, width, height, narrow) : [];
  // Measure the boxes once drawn, so arrows meet their edges.
  useLayoutEffect(() => {
    setSizes(
      boxes.current.slice(0, scene.items.length).map((b) => ({ w: b?.offsetWidth ?? 0, h: b?.offsetHeight ?? 0 })),
    );
  }, [scene, width]);
  const column = isColumn(scene, narrow);
  const stepDelay = 0.45;
  const arrowsStart = scene.items.length * stepDelay + 0.2;

  return (
    <div ref={wrap} className="relative w-full" style={{ height }}>
      {width > 0 && sizes.length === scene.items.length && (
        <svg width={width} height={height} className="absolute inset-0" aria-hidden>
          <defs>
            <marker
              id={`viz-head-${index}`}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M0 0 L10 5 L0 10z" fill="#3d6b4b" />
            </marker>
          </defs>
          {(scene.arrows ?? []).map((a, k) => {
            const back = column && a.to < a.from;
            const { d } = arrowPath(
              points[a.from],
              points[a.to],
              sizes[a.from],
              sizes[a.to],
              back ? width * 0.42 : column ? 0 : 14,
            );
            return (
              <path
                key={k}
                d={d}
                pathLength={1}
                className="viz-draw"
                style={{ animationDelay: `${arrowsStart + k * 0.3}s` }}
                fill="none"
                stroke="#3d6b4b"
                strokeWidth={2.5}
                strokeLinecap="round"
                markerEnd={`url(#viz-head-${index})`}
              />
            );
          })}
        </svg>
      )}
      {width > 0 &&
        (scene.arrows ?? []).map((a, k) => {
          if (!a.label || sizes.length !== scene.items.length) return null;
          const back = column && a.to < a.from;
          const { mid } = arrowPath(
            points[a.from],
            points[a.to],
            sizes[a.from],
            sizes[a.to],
            back ? width * 0.42 : column ? 0 : 14,
          );
          return (
            <span
              key={`l${k}`}
              className="viz-in absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-white px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-tick shadow-sm"
              style={{ left: mid.x, top: mid.y, animationDelay: `${arrowsStart + k * 0.3 + 0.3}s` }}
            >
              {a.label}
            </span>
          );
        })}
      {width > 0 &&
        scene.items.map((item, i) => (
          <div
            key={i}
            ref={(el) => {
              boxes.current[i] = el;
            }}
            className={`leaf viz-in absolute -translate-x-1/2 -translate-y-1/2 px-3 py-2 text-center ${
              scene.highlight === i ? "viz-glow" : ""
            } ${scene.layout === "focus" && i === 0 && scene.items.length > 1 ? "border-2 border-sage" : ""}`}
            style={{
              left: points[i].x,
              top: points[i].y,
              width: boxWidth(scene, width, narrow, i),
              animationDelay: `${i * stepDelay}s`,
            }}
          >
            <p className="font-serif text-base leading-snug font-bold text-ink">{item.label}</p>
            {item.detail && <p className="mt-0.5 text-sm leading-snug text-zinc-600">{item.detail}</p>}
          </div>
        ))}
    </div>
  );
}

/**
 * The visual explanation player for one idea. Loads a plan (from Gemini when online, else from the
 * lecture's key facts), then plays it: each scene's narration is spoken, and the next scene follows
 * when it finishes. Pausing, skipping or closing stops the voice.
 */
export default function VisualExplainer({
  pack,
  conceptId,
  voice,
  voiceOn = true,
  local = false,
  onClose,
}: {
  pack: StudyPack;
  conceptId: string;
  voice?: VoiceKey;
  voiceOn?: boolean;
  /** On-device practice: no network, browser voice. */
  local?: boolean;
  onClose: () => void;
}) {
  const concept = pack.concepts.find((c) => c.id === conceptId) ?? pack.concepts[0];
  const [plan, setPlan] = useState<VisualPlan | null>(null);
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      let next: VisualPlan = fallbackPlan(concept);
      if (!local && navigator.onLine) {
        try {
          const res = await fetch("/api/visual", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ lectureId: pack.lectureId, conceptId: concept.id }),
          });
          if (res.ok) next = ((await res.json()) as { plan: VisualPlan }).plan;
        } catch {
          /* offline: the lecture's own key facts */
        }
      }
      if (active) setPlan(next);
    })();
    return () => {
      active = false;
    };
  }, [concept, local, pack.lectureId]);

  const scene = plan?.scenes[idx];
  // Narrate the current scene, then move on. Changing scene, pausing or closing cancels this.
  useEffect(() => {
    if (!plan || !scene || !playing) return;
    let cancelled = false;
    (async () => {
      if (voiceOn) await (local ? speakLocally(scene.narration, voice) : speak(scene.narration, voice));
      else await wait(Math.max(2500, scene.narration.split(/\s+/).length * 330));
      if (cancelled) return;
      await wait(700);
      if (cancelled) return;
      if (idx < plan.scenes.length - 1) setIdx(idx + 1);
      else {
        setPlaying(false);
        setFinished(true);
      }
    })();
    return () => {
      cancelled = true;
      stopSpeaking();
    };
  }, [plan, scene, idx, playing, voiceOn, local, voice]);

  function go(to: number) {
    if (!plan) return;
    setFinished(false);
    setIdx(Math.max(0, Math.min(plan.scenes.length - 1, to)));
  }
  function close() {
    stopSpeaking();
    onClose();
  }

  return (
    <section aria-labelledby="visual-heading" className="card flex flex-col gap-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="visual-heading" className="text-lg font-bold">
          {plan ? plan.title : `Drawing ${concept.name}…`}
        </h2>
        {plan && (
          <span className="text-sm text-zinc-600">
            Scene {idx + 1} of {plan.scenes.length}
          </span>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-rule bg-white p-2">
        {!plan || !scene ? (
          <p role="status" className="py-16 text-center text-zinc-600">
            Sketching it out…
          </p>
        ) : (
          <Stage key={idx} scene={scene} index={idx} />
        )}
      </div>

      {/* The narration as captions, so it works with the sound off too. */}
      <p aria-live="polite" className="min-h-[3em] font-serif text-lg leading-snug text-ink">
        {scene?.narration}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn btn-secondary min-h-11 px-3 py-1.5 text-sm"
          disabled={!plan || idx === 0}
          onClick={() => go(idx - 1)}
        >
          Back
        </button>
        {finished ? (
          <button
            type="button"
            className="btn btn-primary min-h-11 px-4 py-1.5 text-sm"
            onClick={() => {
              setFinished(false);
              setIdx(0);
              setPlaying(true);
            }}
          >
            Watch again
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary min-h-11 px-4 py-1.5 text-sm"
            disabled={!plan}
            aria-pressed={!playing}
            onClick={() => setPlaying((p) => !p)}
          >
            {playing ? "Pause" : "Play"}
          </button>
        )}
        <button
          type="button"
          className="btn btn-secondary min-h-11 px-3 py-1.5 text-sm"
          disabled={!plan || idx >= (plan?.scenes.length ?? 1) - 1}
          onClick={() => go(idx + 1)}
        >
          Next
        </button>
        <button type="button" className="btn btn-ghost ms-auto min-h-11 px-3 text-sm" onClick={close}>
          Close
        </button>
      </div>
    </section>
  );
}
