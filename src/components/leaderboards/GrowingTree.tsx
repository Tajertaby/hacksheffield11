"use client";

// A tree that grows with your points, so progress feels like something you're building rather
// than a number. It grows from a seed to a full tree at FULL_TREE points; after that every
// FEATURE_STEP points adds something new to the scene. Since your last visit it animates from where
// it was to where it is now. Reduced-motion settings skip the animation and show the result.
import { useEffect, useRef, useState } from "react";

const FULL_TREE = 500;
const FEATURE_STEP = 100;
const SEEN_KEY = "clueless:tree-points";
const GROUND = 300;
const CX = 320;

const clamp = (v: number) => Math.max(0, Math.min(1, v));
/** How far a part has grown, given the tree's overall growth and when that part starts. */
const part = (p: number, start: number, span = 0.22) => clamp((p - start) / span);

const BRANCHES = [
  { at: 0.55, angle: -38, length: 70, start: 0.3 },
  { at: 0.62, angle: 40, length: 64, start: 0.38 },
  { at: 0.78, angle: -55, length: 48, start: 0.5 },
  { at: 0.82, angle: 58, length: 44, start: 0.58 },
];
const CANOPY = [
  { dx: 0, dy: -10, r: 62, start: 0.42 },
  { dx: -58, dy: 18, r: 46, start: 0.5 },
  { dx: 58, dy: 16, r: 46, start: 0.56 },
  { dx: -30, dy: -44, r: 42, start: 0.64 },
  { dx: 32, dy: -46, r: 42, start: 0.7 },
  { dx: 0, dy: 34, r: 44, start: 0.76 },
];
const LEAF = ["#2e7a4e", "#3f9a5f", "#5bb174"];

function Flowers() {
  return (
    <g>
      {[60, 92, 124, 150].map((x, i) => (
        <g key={x} transform={`translate(${x} ${GROUND - 4})`}>
          <line x1="0" y1="0" x2="0" y2="-22" stroke="#2e7a4e" strokeWidth="2.5" />
          {[0, 72, 144, 216, 288].map((a) => (
            <ellipse
              key={a}
              cx="0"
              cy="-30"
              rx="5"
              ry="9"
              fill={["#e8a0bf", "#f2c94c", "#bb9af7", "#f28b82"][i]}
              transform={`rotate(${a} 0 -24)`}
            />
          ))}
          <circle cx="0" cy="-24" r="4" fill="#f2c94c" />
        </g>
      ))}
    </g>
  );
}
function Grass() {
  return (
    <g stroke="#3f9a5f" strokeWidth="2.5" strokeLinecap="round" fill="none">
      {[200, 230, 410, 440, 560, 590].map((x) => (
        <path
          key={x}
          d={`M${x} ${GROUND} q-4 -16 -10 -22 M${x} ${GROUND} q2 -18 0 -26 M${x} ${GROUND} q6 -14 12 -20`}
        />
      ))}
    </g>
  );
}
function Bush() {
  return (
    <g fill="#3f9a5f">
      <circle cx="520" cy={GROUND - 18} r="24" />
      <circle cx="548" cy={GROUND - 24} r="28" />
      <circle cx="578" cy={GROUND - 16} r="22" />
    </g>
  );
}
function Butterflies() {
  return (
    <g>
      {[
        [150, 150, "#bb9af7"],
        [470, 120, "#f2c94c"],
      ].map(([x, y, c]) => (
        <g key={String(x)} transform={`translate(${x} ${y})`} className="tree-flutter">
          <ellipse cx="-7" cy="0" rx="8" ry="11" fill={String(c)} />
          <ellipse cx="7" cy="0" rx="8" ry="11" fill={String(c)} />
          <rect x="-1.5" y="-9" width="3" height="18" rx="1.5" fill="#1b2a4a" />
        </g>
      ))}
    </g>
  );
}
function Bird() {
  return (
    <g transform={`translate(${CX + 92} ${GROUND - 150})`}>
      <ellipse cx="0" cy="0" rx="14" ry="10" fill="#6b4fa0" />
      <circle cx="11" cy="-7" r="7" fill="#6b4fa0" />
      <circle cx="13" cy="-8" r="1.6" fill="white" />
      <path d="M18 -7 l7 2 -7 2z" fill="#f2c94c" />
      <path d="M-12 -2 l-10 -6 2 10z" fill="#4b3a7a" />
    </g>
  );
}
function Sun() {
  return (
    <g transform="translate(570 60)">
      {Array.from({ length: 10 }, (_, i) => (
        <line
          key={i}
          x1="0"
          y1="-38"
          x2="0"
          y2="-50"
          stroke="#f2c94c"
          strokeWidth="4"
          strokeLinecap="round"
          transform={`rotate(${i * 36})`}
        />
      ))}
      <circle r="30" fill="#f2c94c" />
    </g>
  );
}
function Clouds() {
  return (
    <g fill="white" stroke="#c5d2e3" strokeWidth="2">
      {[
        [110, 64],
        [410, 44],
      ].map(([x, y]) => (
        <g key={x}>
          <circle cx={x} cy={y} r="18" />
          <circle cx={x + 22} cy={y - 8} r="22" />
          <circle cx={x + 46} cy={y} r="17" />
        </g>
      ))}
    </g>
  );
}
function Mushrooms() {
  return (
    <g>
      {[
        [250, 1],
        [270, 0.75],
      ].map(([x, s]) => (
        <g key={x} transform={`translate(${x} ${GROUND}) scale(${s})`}>
          <rect x="-4" y="-16" width="8" height="16" rx="3" fill="#f5ecd7" />
          <path d="M-16 -14 a16 12 0 0 1 32 0z" fill="#c2553f" />
          <circle cx="-6" cy="-20" r="2.5" fill="white" />
          <circle cx="5" cy="-19" r="2" fill="white" />
        </g>
      ))}
    </g>
  );
}
function Rabbit() {
  return (
    <g transform={`translate(455 ${GROUND - 4})`} fill="#d8cfc4" stroke="#8c8178" strokeWidth="1.5">
      <ellipse cx="0" cy="-12" rx="16" ry="12" />
      <circle cx="16" cy="-22" r="9" />
      <ellipse cx="14" cy="-40" rx="3.5" ry="11" />
      <ellipse cx="21" cy="-39" rx="3.5" ry="11" />
      <circle cx="-15" cy="-12" r="4" fill="white" />
    </g>
  );
}
function Pond() {
  return (
    <g>
      <ellipse cx="160" cy={GROUND + 22} rx="70" ry="14" fill="#8fc7e8" />
      <path d="M120 322 q10 -4 20 0 M170 324 q10 -4 20 0" stroke="white" strokeWidth="2" fill="none" />
    </g>
  );
}
function LittleTree() {
  return (
    <g>
      <rect x="27" y={GROUND - 60} width="8" height="60" fill="#7a5230" />
      <circle cx="31" cy={GROUND - 72} r="26" fill="#3f9a5f" />
    </g>
  );
}

/** What appears, in order, once the tree is fully grown: one more every FEATURE_STEP points. */
// Each feature has a layer so nothing hides behind something drawn later: sky behind everything,
// ground scenery behind the tree, and animals in front of it.
type Layer = "sky" | "ground" | "front";
const FEATURES: { name: string; layer: Layer; Draw: () => React.ReactElement }[] = [
  { name: "flowers", layer: "ground", Draw: Flowers },
  { name: "grass", layer: "ground", Draw: Grass },
  { name: "a bush", layer: "ground", Draw: Bush },
  { name: "butterflies", layer: "front", Draw: Butterflies },
  { name: "a bird", layer: "front", Draw: Bird },
  { name: "the sun", layer: "sky", Draw: Sun },
  { name: "clouds", layer: "sky", Draw: Clouds },
  { name: "mushrooms", layer: "ground", Draw: Mushrooms },
  { name: "a rabbit", layer: "front", Draw: Rabbit },
  { name: "a pond", layer: "ground", Draw: Pond },
  { name: "a little tree", layer: "ground", Draw: LittleTree },
];
const APPLES = [
  [-40, -20],
  [30, -50],
  [62, 10],
  [-62, 30],
  [8, 20],
  [-20, -60],
  [44, 38],
  [-48, -40],
];

function Scene({ points }: { points: number }) {
  const p = clamp(points / FULL_TREE);
  const trunkH = 14 + 176 * p;
  const trunkW = 8 + 18 * p;
  const top = GROUND - trunkH;
  const extra = Math.max(0, Math.floor((points - FULL_TREE) / FEATURE_STEP));
  const features = FEATURES.slice(0, extra);
  const apples = APPLES.slice(0, Math.max(0, extra - FEATURES.length));
  const layer = (which: Layer) =>
    features
      .filter((f) => f.layer === which)
      .map(({ name, Draw }) => (
        <g key={name} className="tree-pop">
          <Draw />
        </g>
      ));

  return (
    <svg viewBox="0 0 640 360" className="h-auto w-full" aria-hidden>
      {/* Ground */}
      <path d={`M0 ${GROUND} Q160 ${GROUND - 12} 320 ${GROUND} T640 ${GROUND} V360 H0Z`} fill="#dcebd2" />
      <path
        d={`M0 ${GROUND} Q160 ${GROUND - 12} 320 ${GROUND} T640 ${GROUND}`}
        fill="none"
        stroke="#3f9a5f"
        strokeWidth="3"
      />

      {layer("sky")}
      {layer("ground")}

      {/* Seed, before anything has grown */}
      {p < 0.04 && <ellipse cx={CX} cy={GROUND + 4} rx="9" ry="6" fill="#7a5230" />}

      {/* Trunk and branches */}
      {p >= 0.04 && (
        <g fill="#7a5230" stroke="#7a5230">
          <path
            d={`M${CX - trunkW / 2} ${GROUND} L${CX - trunkW / 4} ${top} L${CX + trunkW / 4} ${top} L${CX + trunkW / 2} ${GROUND}Z`}
            strokeWidth="0"
          />
          {BRANCHES.map((b) => {
            const g = part(p, b.start);
            if (!g) return null;
            const y0 = GROUND - trunkH * b.at;
            const rad = (b.angle * Math.PI) / 180;
            const len = b.length * g;
            return (
              <line
                key={b.angle}
                x1={CX}
                y1={y0}
                x2={CX + Math.sin(rad) * len}
                y2={y0 - Math.cos(rad) * len}
                strokeWidth={6 * (0.5 + p / 2)}
                strokeLinecap="round"
              />
            );
          })}
        </g>
      )}

      {/* First leaves on the sprout */}
      {p >= 0.04 && p < 0.5 && (
        <g fill={LEAF[1]} opacity={1 - part(p, 0.38, 0.12)}>
          <ellipse cx={CX - 10} cy={top - 4} rx="11" ry="5" transform={`rotate(-30 ${CX - 10} ${top - 4})`} />
          <ellipse cx={CX + 10} cy={top - 6} rx="11" ry="5" transform={`rotate(25 ${CX + 10} ${top - 6})`} />
        </g>
      )}

      {/* Canopy */}
      {CANOPY.map((c, i) => {
        const g = part(p, c.start);
        return g ? <circle key={i} cx={CX + c.dx} cy={top + c.dy} r={c.r * g} fill={LEAF[i % LEAF.length]} /> : null;
      })}

      {layer("front")}

      {/* Apples, once the meadow is complete */}
      {apples.map(([dx, dy]) => (
        <circle key={`${dx},${dy}`} className="tree-pop" cx={CX + dx} cy={top + dy} r="7" fill="#c2553f" />
      ))}
    </svg>
  );
}

/** Your tree, grown by your points. Fetches your total from the friends leaderboard. */
export default function GrowingTree() {
  const [points, setPoints] = useState<number | null>(null);
  const [shown, setShown] = useState(0);
  const [gained, setGained] = useState(0);
  const frame = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch("/api/friends", { cache: "no-store", signal: controller.signal });
        if (!res.ok) return;
        const data = (await res.json()) as { leaderboard: { self: boolean; points: number }[] };
        const mine = data.leaderboard.find((r) => r.self)?.points ?? 0;
        if (!controller.signal.aborted) setPoints(mine);
      } catch {
        /* the leaderboard above shows the error */
      }
    }
    void load();
    const timer = setInterval(() => !document.hidden && void load(), 30000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, []);

  // Grow from the last value this device saw to the current one.
  useEffect(() => {
    if (points === null) return;
    let from = 0;
    try {
      from = Number(localStorage.getItem(SEEN_KEY) ?? 0) || 0;
      localStorage.setItem(SEEN_KEY, String(points));
    } catch {
      /* no storage: just show the current tree */
    }
    const start = Math.min(from, points);
    // The difference since last time is browser-only, read here after loading.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setGained(Math.max(0, points - from));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || start === points) {
      setShown(points);
      return;
    }
    const began = performance.now();
    const duration = Math.min(2400, 900 + (points - start) * 4);
    const tick = (now: number) => {
      const t = Math.min(1, (now - began) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(start + (points - start) * eased);
      if (t < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [points]);

  if (points === null) return null;

  const extra = Math.max(0, Math.floor((points - FULL_TREE) / FEATURE_STEP));
  const next = FEATURES[extra];
  const caption =
    points < FULL_TREE
      ? `${FULL_TREE - points} more points until your tree is fully grown.`
      : next
        ? `Fully grown! At ${FULL_TREE + (extra + 1) * FEATURE_STEP} points you'll add ${next.name}.`
        : extra < FEATURES.length + APPLES.length
          ? `Your meadow is complete. Every ${FEATURE_STEP} points now grows an apple.`
          : "Your tree and meadow are complete. Keep teaching!";

  return (
    <section aria-labelledby="tree-heading" className="card space-y-3 p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="tree-heading" className="text-xl font-bold">
          Your tree
        </h2>
        <p className="text-sm text-zinc-600">
          <strong className="text-ink tabular-nums">{Math.round(points)}</strong> points
          {gained > 0 && <span className="ms-2 font-semibold text-tick">+{gained} since your last visit</span>}
        </p>
      </div>
      <div className="overflow-hidden rounded-md bg-gradient-to-b from-sky-50 to-white">
        <Scene points={shown} />
      </div>
      <p className="text-sm text-zinc-600" role="status">
        {caption}
      </p>
    </section>
  );
}
