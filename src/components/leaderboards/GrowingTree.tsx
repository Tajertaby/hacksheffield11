"use client";

// A tree that grows with your points, so progress feels like something you're building rather
// than a number. It grows from a seed to a full tree at FULL_TREE points; after that every
// FEATURE_STEP points adds something new to the scene. Since your last visit it animates from where
// it was to where it is now. Reduced-motion settings skip the animation and show the result.
//
// The drawing aims for a natural look: a tapered, slightly leaning trunk with bark shading, curved
// branches with twigs, and a canopy painted in layers of shade and sunlight. The clump
// layout comes from a fixed seed, so everyone's tree has the same shape and it never jumps around.
import { useEffect, useRef, useState } from "react";
import { FEATURE_STEP, FULL_TREE } from "@/lib/client/tree";

const SEEN_KEY = "clueless:tree-points";
const GROUND = 300;
const CX = 320;

const clamp = (v: number) => Math.max(0, Math.min(1, v));
/** How far a part has grown, given the tree's overall growth and when that part starts. */
const part = (p: number, start: number, span = 0.22) => clamp((p - start) / span);

/** Small seeded random generator (mulberry32): the same "random" tree on every render. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A curved, tapering limb from (x1,y1) to (x2,y2), as a filled outline. */
function limb(x1: number, y1: number, x2: number, y2: number, w1: number, w2: number, bend: number) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const cx = (x1 + x2) / 2 + nx * bend;
  const cy = (y1 + y2) / 2 + ny * bend;
  const wm = (w1 + w2) / 4;
  return (
    `M${x1 + (nx * w1) / 2} ${y1 + (ny * w1) / 2}` +
    `Q${cx + nx * wm} ${cy + ny * wm} ${x2 + (nx * w2) / 2} ${y2 + (ny * w2) / 2}` +
    `L${x2 - (nx * w2) / 2} ${y2 - (ny * w2) / 2}` +
    `Q${cx - nx * wm} ${cy - ny * wm} ${x1 - (nx * w1) / 2} ${y1 - (ny * w1) / 2}Z`
  );
}

// Main limbs: where they leave the trunk (fraction of its height), their angle from vertical, length,
// when they start growing, their thickness relative to the trunk, and their twigs
// ([position along the limb, angle, length as a fraction of the limb]).
const BRANCHES = [
  {
    at: 0.5,
    angle: -50,
    length: 84,
    start: 0.3,
    w: 0.42,
    bend: -8,
    twigs: [
      [0.55, -22, 0.5],
      [0.82, -78, 0.38],
    ],
  },
  {
    at: 0.57,
    angle: 52,
    length: 80,
    start: 0.36,
    w: 0.4,
    bend: 8,
    twigs: [
      [0.5, 20, 0.5],
      [0.8, 80, 0.36],
    ],
  },
  { at: 0.72, angle: -28, length: 64, start: 0.46, w: 0.32, bend: -5, twigs: [[0.62, -62, 0.45]] },
  { at: 0.76, angle: 32, length: 60, start: 0.52, w: 0.3, bend: 5, twigs: [[0.6, 64, 0.45]] },
  { at: 0.9, angle: -6, length: 46, start: 0.58, w: 0.26, bend: 3, twigs: [[0.7, 30, 0.4]] },
] as const;

// Leaf clumps in the canopy: centre ones grow first, outer ones last. Offsets are from the trunk top.
const CLUMPS = (() => {
  const rand = seeded(11);
  return Array.from({ length: 48 }, () => {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand());
    return {
      dx: Math.cos(a) * d * 112,
      dy: Math.sin(a) * d * 74 - 8,
      r: 14 + rand() * 12,
      start: 0.4 + d * 0.4 + rand() * 0.04,
    };
  }).sort((a, b) => b.dy - a.dy); // lower clumps first, so the upper ones sit on top of them
})();

// Sun-lit greens, from shadowed underside to sunlit edge.
const LEAF = { deep: "#24502e", base: "#356f3c", lit: "#5d9a4c", glint: "#9cc46e" };

/** Reusable gradients and filters for the scene. */
function Defs() {
  return (
    <defs>
      <linearGradient id="tree-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#bcdcef" />
        <stop offset="70%" stopColor="#e4f0ec" />
        <stop offset="100%" stopColor="#f3f5e6" />
      </linearGradient>
      <linearGradient id="tree-ground" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#86b86a" />
        <stop offset="35%" stopColor="#6d9f55" />
        <stop offset="100%" stopColor="#557f43" />
      </linearGradient>
      <linearGradient id="tree-bark" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#3f2a1a" />
        <stop offset="45%" stopColor="#5e4029" />
        <stop offset="80%" stopColor="#7d5a3b" />
        <stop offset="100%" stopColor="#5a3d27" />
      </linearGradient>
      <radialGradient id="tree-apple" cx="35%" cy="35%" r="70%">
        <stop offset="0%" stopColor="#e8564a" />
        <stop offset="70%" stopColor="#b8322a" />
        <stop offset="100%" stopColor="#80211c" />
      </radialGradient>
      <radialGradient id="tree-sun" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#fff8dc" stopOpacity="0.95" />
        <stop offset="22%" stopColor="#ffeaa6" stopOpacity="0.55" />
        <stop offset="55%" stopColor="#f9d77a" stopOpacity="0.16" />
        <stop offset="100%" stopColor="#f9d77a" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="tree-sun-disc" cx="45%" cy="42%">
        <stop offset="0%" stopColor="#fffef8" />
        <stop offset="60%" stopColor="#fff5cf" />
        <stop offset="100%" stopColor="#ffe59a" />
      </radialGradient>
      {/* Each cloud puff: sunlit white on top, cool grey-blue underneath. */}
      <linearGradient id="tree-cloud-puff" x1="0.3" y1="0" x2="0.5" y2="1">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="55%" stopColor="#f4f7f9" />
        <stop offset="100%" stopColor="#c9d5df" />
      </linearGradient>
      {/* Turbulence warps the puffs' edges into wisps, then a light blur softens them. */}
      <filter id="tree-cloud" x="-25%" y="-40%" width="150%" height="180%">
        <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="3" seed="4" result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="13" xChannelSelector="R" yChannelSelector="G" />
        <feGaussianBlur stdDeviation="1.1" />
      </filter>
      <filter id="tree-glow" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="4" />
      </filter>
      <linearGradient id="tree-water" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#9fcfe3" />
        <stop offset="100%" stopColor="#5f9fbf" />
      </linearGradient>
      <filter id="tree-soft" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="6" />
      </filter>
    </defs>
  );
}

type Blob = { x: number; y: number; r: number; o?: number };

/**
 * Foliage painted in layers, like a landscape painter would: a shadowed silhouette, a mid-green body
 * nudged toward the sun, then sunlit tops on the upper right only. Flat layers read as one leafy mass
 * rather than a pile of shiny balls.
 */
function Foliage({ blobs }: { blobs: Blob[] }) {
  if (!blobs.length) return null;
  const xs = blobs.map((b) => b.x);
  const ys = blobs.map((b) => b.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const w = Math.max(1, Math.max(...xs) - Math.min(...xs)) / 2;
  const h = Math.max(1, Math.max(...ys) - Math.min(...ys)) / 2;
  // How much sun each clump catches: more at the top and on the sun's (right) side.
  const light = (b: Blob) => clamp(0.2 + ((cy - b.y) / h) * 0.55 + ((b.x - cx) / w) * 0.25);
  return (
    <g>
      <g fill={LEAF.deep}>
        {blobs.map((b, i) => (
          <circle key={i} cx={b.x} cy={b.y} r={b.r} opacity={b.o ?? 1} />
        ))}
      </g>
      <g fill={LEAF.base}>
        {blobs.map((b, i) => (
          <circle key={i} cx={b.x + b.r * 0.12} cy={b.y - b.r * 0.18} r={b.r * 0.8} opacity={b.o ?? 1} />
        ))}
      </g>
      <g fill={LEAF.lit}>
        {blobs.map((b, i) =>
          light(b) > 0.42 ? (
            <circle key={i} cx={b.x + b.r * 0.3} cy={b.y - b.r * 0.36} r={b.r * 0.5} opacity={(b.o ?? 1) * 0.75} />
          ) : null,
        )}
      </g>
      <g fill={LEAF.glint}>
        {blobs.map((b, i) =>
          i % 3 === 0 && light(b) > 0.6 ? (
            <circle key={i} cx={b.x + b.r * 0.42} cy={b.y - b.r * 0.52} r={b.r * 0.16} opacity={(b.o ?? 1) * 0.55} />
          ) : null,
        )}
      </g>
    </g>
  );
}

/** A single pointed leaf, for the young sprout. */
function Leaf({ x, y, angle, size }: { x: number; y: number; angle: number; size: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${size})`}>
      <path d="M0 0 C6 -7 17 -7 24 0 C17 7 6 7 0 0Z" fill={LEAF.base} />
      <path d="M0 0 C6 -7 17 -7 24 0" fill={LEAF.lit} opacity="0.7" />
      <path d="M1 0 L21 0" stroke={LEAF.deep} strokeWidth="0.8" />
    </g>
  );
}

function Flowers() {
  // Daisies and buttercups on gently curved stems.
  return (
    <g>
      {[
        [62, 1, "#fdfdf8", "#f2c230"],
        [92, 0.8, "#f5d34b", "#c98a12"],
        [122, 0.95, "#fdfdf8", "#f2c230"],
        [148, 0.75, "#e9a3c3", "#f6d36a"],
      ].map(([x, s, petal, middle]) => (
        <g key={String(x)} transform={`translate(${x} ${GROUND - 2}) scale(${s})`}>
          <path d="M0 0 q-3 -12 1 -24" stroke="#4d8a3e" strokeWidth="2" fill="none" />
          <path d="M0 -8 q-8 -4 -10 -10 q7 0 10 8z" fill="#5b9a46" />
          {Array.from({ length: 8 }, (_, i) => (
            <ellipse
              key={i}
              cx="1"
              cy="-32"
              rx="2.6"
              ry="7"
              fill={String(petal)}
              stroke="#d9d6c4"
              strokeWidth="0.4"
              transform={`rotate(${i * 45} 1 -25)`}
            />
          ))}
          <circle cx="1" cy="-25" r="3.6" fill={String(middle)} />
        </g>
      ))}
    </g>
  );
}
function Grass() {
  const rand = seeded(5);
  return (
    <g strokeLinecap="round" fill="none">
      {[196, 214, 232, 404, 422, 440, 556, 574, 592].map((x) =>
        [-1, 0, 1].map((k) => {
          const h = 14 + rand() * 14;
          const lean = k * (4 + rand() * 5);
          return (
            <path
              key={`${x}${k}`}
              d={`M${x + k * 3} ${GROUND + 2} q${lean / 2} ${-h * 0.6} ${lean} ${-h}`}
              stroke={rand() > 0.5 ? "#4f8a3c" : "#6aa64e"}
              strokeWidth="2"
            />
          );
        }),
      )}
    </g>
  );
}
function Bush() {
  return (
    <g>
      <ellipse cx="548" cy={GROUND + 2} rx="44" ry="6" fill="#2f4a26" opacity="0.25" filter="url(#tree-soft)" />
      <Foliage
        blobs={[
          [516, GROUND - 14, 20],
          [578, GROUND - 13, 19],
          [536, GROUND - 26, 24],
          [562, GROUND - 28, 23],
          [548, GROUND - 40, 18],
        ].map(([x, y, r]) => ({ x, y, r }))}
      />
    </g>
  );
}
function Butterflies() {
  return (
    <g>
      {[
        [150, 150, "#f0a64a", "#c46d1f"],
        [470, 120, "#9fb8e8", "#5f7fc0"],
      ].map(([x, y, wing, edge]) => (
        <g key={String(x)} transform={`translate(${x} ${y})`} className="tree-flutter">
          <path d="M0 0 C-6 -14 -18 -14 -16 -2 C-15 4 -6 4 0 0Z" fill={String(wing)} stroke={String(edge)} />
          <path d="M0 0 C6 -14 18 -14 16 -2 C15 4 6 4 0 0Z" fill={String(wing)} stroke={String(edge)} />
          <path d="M0 1 C-4 8 -11 10 -11 4 C-10 1 -5 1 0 1Z" fill={String(edge)} />
          <path d="M0 1 C4 8 11 10 11 4 C10 1 5 1 0 1Z" fill={String(edge)} />
          <rect x="-1" y="-6" width="2" height="13" rx="1" fill="#2a2018" />
          <path d="M0 -6 q-3 -5 -5 -6 M0 -6 q3 -5 5 -6" stroke="#2a2018" strokeWidth="0.8" fill="none" />
        </g>
      ))}
    </g>
  );
}
function Bird() {
  // A robin: brown back, orange breast, perched at the edge of the canopy.
  return (
    <g transform={`translate(${CX + 92} ${GROUND - 150})`}>
      <path d="M-14 2 l-12 6 4 -10z" fill="#5a4330" />
      <ellipse cx="0" cy="0" rx="14" ry="10" fill="#7a5c40" />
      <ellipse cx="4" cy="3" rx="9" ry="7" fill="#e07a3c" />
      <path d="M-10 -3 q8 -6 14 2 q-8 2 -14 -2z" fill="#5a4330" />
      <circle cx="11" cy="-6" r="7" fill="#7a5c40" />
      <path d="M9 -2 q4 4 8 1 q-2 -4 -8 -1z" fill="#e07a3c" />
      <circle cx="13.5" cy="-7.5" r="1.6" fill="#111" />
      <circle cx="14" cy="-8" r="0.5" fill="white" />
      <path d="M17.5 -6 l6 1.5 -6 1.5z" fill="#3b2f22" />
      <path d="M-1 9 v5 M3 9 v5" stroke="#3b2f22" strokeWidth="1.2" />
    </g>
  );
}
/** The sun, always up in the top corner of the sky. */
function Sun() {
  // A wide atmospheric bloom, a blurred inner glow, and a bright disc with no hard outline.
  return (
    <g transform="translate(570 60)">
      <circle r="105" fill="url(#tree-sun)" />
      <circle r="30" fill="#fff4cc" opacity="0.7" filter="url(#tree-glow)" />
      <circle r="21" fill="url(#tree-sun-disc)" />
    </g>
  );
}

// Clouds float at the height a fully grown canopy reaches, so a tall tree passes behind them. The
// sun is up and to the right, so each cloud's shadow falls a little to the left of it on the ground.
const CLOUDS = [
  { x: 360, y: 50, s: 1.15, shadow: 330, delay: "0s" },
  { x: 150, y: 84, s: 0.95, shadow: 118, delay: "-9s" },
  { x: 505, y: 128, s: 0.7, shadow: 480, delay: "-17s" },
];

// Puffs of a cumulus cloud, centred on (0, 0): a flat base with billows piled higher in the middle.
const PUFFS = [
  [-44, 8, 13],
  [-30, 0, 18],
  [-12, -12, 22],
  [6, -20, 24],
  [24, -10, 20],
  [40, 0, 16],
  [52, 9, 11],
  [-20, 6, 17],
  [14, 4, 19],
  [-4, -2, 20],
  [32, 8, 14],
];

/** One cumulus cloud: shaded billows with wispy edges and a cool, flat underside. */
function Cloud() {
  return (
    <g filter="url(#tree-cloud)">
      <ellipse cx="4" cy="14" rx="58" ry="9" fill="#c3cfd9" />
      {PUFFS.map(([x, y, r]) => (
        <circle key={`${x},${y}`} cx={x} cy={y} r={r} fill="url(#tree-cloud-puff)" />
      ))}
      {/* Sunlit tops on the side facing the sun (upper right). */}
      <circle cx="12" cy="-26" r="13" fill="white" opacity="0.9" />
      <circle cx="30" cy="-14" r="10" fill="white" opacity="0.8" />
    </g>
  );
}

/** Cloud shadows: soft dark patches on the ground under each cloud, drifting with it. */
function CloudShadows() {
  return (
    <g>
      {CLOUDS.map((c) => (
        <g key={c.x} className="tree-drift" style={{ animationDelay: c.delay }}>
          <ellipse
            cx={c.shadow}
            cy={GROUND + 16}
            rx={56 * c.s}
            ry={7 * c.s}
            fill="#2f4a26"
            opacity="0.24"
            filter="url(#tree-soft)"
          />
        </g>
      ))}
    </g>
  );
}

/** The clouds themselves: partly see-through, so a tree that grows into them still shows. */
function Clouds() {
  return (
    <g opacity="0.62">
      {CLOUDS.map((c) => (
        <g key={c.x} className="tree-drift" style={{ animationDelay: c.delay }}>
          <g transform={`translate(${c.x} ${c.y}) scale(${c.s})`}>
            <Cloud />
          </g>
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
          <path d="M-4 0 q-1 -9 1 -16 h6 q2 7 1 16z" fill="#efe4cc" stroke="#cbbd9e" strokeWidth="0.6" />
          <path d="M-16 -13 q2 -14 16 -15 q14 1 16 15 q-16 4 -32 0z" fill="#b9432f" />
          <path d="M-12 -16 q6 -9 14 -10" stroke="#d9604a" strokeWidth="2" fill="none" opacity="0.7" />
          <circle cx="-6" cy="-20" r="2.4" fill="#f7efe0" />
          <circle cx="5" cy="-22" r="2" fill="#f7efe0" />
          <circle cx="9" cy="-16" r="1.5" fill="#f7efe0" />
        </g>
      ))}
    </g>
  );
}
function Rabbit() {
  return (
    <g transform={`translate(455 ${GROUND - 2})`}>
      <ellipse cx="2" cy="1" rx="22" ry="4" fill="#2f4a26" opacity="0.25" filter="url(#tree-soft)" />
      <ellipse cx="0" cy="-12" rx="17" ry="12" fill="#a08a72" />
      <ellipse cx="-2" cy="-8" rx="12" ry="7" fill="#b8a38b" />
      <circle cx="16" cy="-22" r="9" fill="#a08a72" />
      <ellipse cx="13" cy="-40" rx="3.6" ry="12" fill="#a08a72" transform="rotate(-8 13 -40)" />
      <ellipse cx="13" cy="-40" rx="1.6" ry="9" fill="#d9a7a0" transform="rotate(-8 13 -40)" />
      <ellipse cx="20" cy="-39" rx="3.6" ry="12" fill="#968067" transform="rotate(10 20 -39)" />
      <circle cx="19" cy="-24" r="1.6" fill="#1d1712" />
      <circle cx="24.5" cy="-20" r="1.2" fill="#6b4a40" />
      <circle cx="-16" cy="-13" r="4.5" fill="#f2ece3" />
    </g>
  );
}
function Pond() {
  return (
    <g>
      <ellipse cx="160" cy={GROUND + 23} rx="74" ry="16" fill="#5b7f45" />
      <ellipse cx="160" cy={GROUND + 22} rx="70" ry="13" fill="url(#tree-water)" />
      <path d="M118 322 q10 -3 20 0 M168 326 q12 -3 22 0" stroke="#e8f4f8" strokeWidth="1.6" fill="none" />
      <ellipse cx="196" cy={GROUND + 18} rx="9" ry="3.5" fill="#4f8a3c" />
      <path d="M92 318 q-2 -18 2 -30 M98 318 q1 -14 5 -22" stroke="#5a7d3a" strokeWidth="2" fill="none" />
      <ellipse cx="94" cy={GROUND - 9} rx="2" ry="6" fill="#6b4a2e" />
    </g>
  );
}
function LittleTree() {
  return (
    <g>
      <ellipse cx="33" cy={GROUND + 2} rx="26" ry="5" fill="#2f4a26" opacity="0.25" filter="url(#tree-soft)" />
      <path d={limb(31, GROUND, 31, GROUND - 58, 9, 4, 2)} fill="url(#tree-bark)" />
      <Foliage
        blobs={[
          [18, GROUND - 62, 15],
          [44, GROUND - 64, 15],
          [31, GROUND - 76, 18],
          [24, GROUND - 88, 12],
          [39, GROUND - 90, 12],
        ].map(([x, y, r]) => ({ x, y, r }))}
      />
    </g>
  );
}

/** What appears, in order, once the tree is fully grown: one more every FEATURE_STEP points. */
// Each feature has a layer so nothing hides behind something drawn later: ground scenery behind the
// tree, and animals in front of it. The sun and clouds are always there, so they are not rewards.
type Layer = "ground" | "front";
const FEATURES: { name: string; layer: Layer; Draw: () => React.ReactElement }[] = [
  { name: "flowers", layer: "ground", Draw: Flowers },
  { name: "grass", layer: "ground", Draw: Grass },
  { name: "a bush", layer: "ground", Draw: Bush },
  { name: "butterflies", layer: "front", Draw: Butterflies },
  { name: "a bird", layer: "front", Draw: Bird },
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
  const trunkW = 6 + 22 * p;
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

  // The trunk leans a touch and flares into roots at the base.
  const lean = 6 * p;
  const spineX = (t: number) => CX + Math.sin(t * Math.PI * 0.9) * lean;
  const halfW = (t: number) => (trunkW / 2) * (1 - 0.6 * t) * (1 + Math.max(0, 0.1 - t) * 6);
  const steps = Array.from({ length: 9 }, (_, i) => i / 8);
  const trunk =
    steps.map((t, i) => `${i ? "L" : "M"}${spineX(t) - halfW(t)} ${GROUND - trunkH * t}`).join("") +
    [...steps]
      .reverse()
      .map((t) => `L${spineX(t) + halfW(t)} ${GROUND - trunkH * t}`)
      .join("") +
    "Z";
  // The canopy spreads as the tree matures, centred a little above the trunk top.
  const spread = 0.55 + 0.45 * p;
  const crownX = spineX(1);

  return (
    <svg viewBox="0 0 640 360" className="h-auto w-full" aria-hidden>
      <Defs />
      {/* Sky, distant hills and the meadow */}
      <rect width="640" height="360" fill="url(#tree-sky)" />
      <Sun />
      <path
        d={`M0 ${GROUND - 34} Q120 ${GROUND - 70} 250 ${GROUND - 38} T520 ${GROUND - 46} T640 ${GROUND - 30} V360 H0Z`}
        fill="#b9d3ad"
      />
      <path
        d={`M0 ${GROUND - 14} Q180 ${GROUND - 44} 360 ${GROUND - 18} T640 ${GROUND - 22} V360 H0Z`}
        fill="#9cc28a"
      />
      <path d={`M0 ${GROUND} Q160 ${GROUND - 12} 320 ${GROUND} T640 ${GROUND} V360 H0Z`} fill="url(#tree-ground)" />

      {layer("ground")}
      <CloudShadows />

      {/* Soft shadow under the tree */}
      {p >= 0.04 && (
        <ellipse
          cx={CX + 14 * p}
          cy={GROUND + 6}
          rx={20 + 110 * p}
          ry={4 + 8 * p}
          fill="#2f4a26"
          opacity={0.18 + 0.12 * p}
          filter="url(#tree-soft)"
        />
      )}

      {/* Seed, before anything has grown */}
      {p < 0.04 && (
        <g>
          <ellipse cx={CX} cy={GROUND + 4} rx="9" ry="6" fill="#6e4a2e" />
          <ellipse cx={CX - 3} cy={GROUND + 2} rx="3" ry="1.6" fill="#a37a52" />
        </g>
      )}

      {/* Trunk, bark texture and branches */}
      {p >= 0.04 && (
        <g>
          {BRANCHES.map((b) => {
            const g = part(p, b.start);
            if (!g) return null;
            const t0 = b.at;
            const x0 = spineX(t0);
            const y0 = GROUND - trunkH * t0;
            const rad = (b.angle * Math.PI) / 180;
            const len = b.length * g * (0.6 + 0.4 * p);
            const x1 = x0 + Math.sin(rad) * len;
            const y1 = y0 - Math.cos(rad) * len;
            const w0 = Math.max(2, trunkW * b.w * (1 - 0.6 * t0) * 1.6);
            return (
              <g key={b.angle} fill="url(#tree-bark)">
                <path d={limb(x0, y0, x1, y1, w0, 1.6, b.bend * g)} />
                {b.twigs.map(([at, angle, frac]) => {
                  const tg = part(p, b.start + 0.1);
                  if (!tg) return null;
                  const tx = x0 + (x1 - x0) * at;
                  const ty = y0 + (y1 - y0) * at;
                  const tr = (angle * Math.PI) / 180;
                  const tl = len * frac * tg;
                  return (
                    <path
                      key={angle}
                      d={limb(tx, ty, tx + Math.sin(tr) * tl, ty - Math.cos(tr) * tl, w0 * 0.45, 1, 2)}
                    />
                  );
                })}
              </g>
            );
          })}
          <path d={trunk} fill="url(#tree-bark)" />
          {p > 0.25 && (
            <g stroke="#3a2617" strokeWidth="1" fill="none" opacity="0.45" strokeLinecap="round">
              {[-0.45, -0.1, 0.25].map((k) => (
                <path
                  key={k}
                  d={`M${spineX(0.08) + halfW(0.08) * k} ${GROUND - trunkH * 0.08} q${3 * k} ${-trunkH * 0.25} ${-2 * k} ${-trunkH * 0.55}`}
                />
              ))}
            </g>
          )}
        </g>
      )}

      {/* First leaves on the sprout, fading as the canopy takes over */}
      {p >= 0.04 && p < 0.5 && (
        <g opacity={1 - part(p, 0.38, 0.12)}>
          <Leaf x={spineX(1)} y={top} angle={-150} size={0.7 + p} />
          <Leaf x={spineX(1)} y={top - 1} angle={-30} size={0.7 + p} />
          {p > 0.12 && <Leaf x={spineX(0.6)} y={GROUND - trunkH * 0.6} angle={-160} size={0.5 + p} />}
          {p > 0.2 && <Leaf x={spineX(0.75)} y={GROUND - trunkH * 0.75} angle={-20} size={0.5 + p} />}
        </g>
      )}

      {/* Canopy: one leafy mass, shaded underneath and lit from the sun's side */}
      <Foliage
        blobs={CLUMPS.flatMap((c) => {
          const g = part(p, c.start);
          // New clumps fade in at a decent size instead of starting as floating dots.
          return g
            ? [
                {
                  x: crownX + c.dx * spread,
                  y: top + c.dy * spread,
                  r: c.r * (0.45 + 0.55 * g) * spread,
                  o: Math.min(1, g * 2.5),
                },
              ]
            : [];
        })}
      />

      {layer("front")}

      {/* Apples, once the meadow is complete */}
      {apples.map(([dx, dy]) => (
        <g key={`${dx},${dy}`} className="tree-pop" transform={`translate(${crownX + dx} ${top + dy})`}>
          <path d="M0 -6 q1 -4 3 -6" stroke="#4a3020" strokeWidth="1.4" fill="none" />
          <path d="M2 -9 q5 -3 8 0 q-4 3 -8 0z" fill="#4f8a3c" />
          <circle r="7" fill="url(#tree-apple)" />
          <ellipse cx="-2.5" cy="-2.5" rx="2" ry="1.3" fill="white" opacity="0.55" />
        </g>
      ))}

      {/* Clouds last: in front of everything, but see-through */}
      <Clouds />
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
