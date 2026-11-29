// Clueless's face on the teach screen, drawn to match the persona icons. Its expression follows the
// session so students can read Clueless at a glance.

import type { VoiceKey } from "@/shared/voices";

/** What Clueless is doing right now; each mood has its own expression. */
export type Mood = "idle" | "listening" | "thinking" | "speaking" | "smug" | "enlightened" | "done";

const LABEL: Record<Mood, string> = {
  idle: "waiting for you",
  listening: "listening closely",
  thinking: "thinking",
  speaking: "talking",
  smug: "looking very sure of itself",
  enlightened: "having a lightbulb moment",
  done: "happy",
};

// The same deep purple as the persona icons (public/jess-flat.png and friends).
const INK = "#300247";

/** A five-point star centred on (x, y). */
function star(x: number, y: number, r: number) {
  return Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    return `${x + Math.cos(a) * rr},${y + Math.sin(a) * rr}`;
  }).join(" ");
}

/** Hair drawn behind the head (Jess's bob frames the face). */
function HairBack({ persona }: { persona: VoiceKey }) {
  if (persona !== "jess") return null;
  return <rect x="20" y="28" width="88" height="80" rx="40" fill={INK} />;
}

/** Hair drawn over the top of the head, matching each persona icon. */
function HairFront({ persona }: { persona: VoiceKey }) {
  if (persona === "jess") {
    return <path d="M31 56C33 40 46 31 64 31s31 9 33 25c-9-6-20-9-33-9s-24 3-33 9Z" fill={INK} />;
  }
  if (persona === "will") {
    return (
      <path d="M29 58C27 37 44 24 65 24c22 0 37 13 35 33-6-7-13-10-21-9 2-5-3-8-9-5-12 5-27 6-41 15Z" fill={INK} />
    );
  }
  // Charlie: curls all over the top.
  const curls = [
    [34, 46],
    [41, 35],
    [52, 28],
    [64, 25],
    [76, 28],
    [87, 35],
    [94, 46],
  ];
  return (
    <g fill={INK}>
      <path d="M31 56c0-17 15-29 33-29s33 12 33 29c-10-5-21-7-33-7s-23 2-33 7Z" />
      {curls.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="9" />
      ))}
    </g>
  );
}

/**
 * Clueless, drawn in the same style as the persona icons. The face follows the mood, and the
 * ring around it breathes with the microphone level (0..1).
 */
export default function Mascot({
  mood,
  persona,
  level = 0,
  size = 96,
}: {
  mood: Mood;
  persona: VoiceKey;
  level?: number;
  size?: number;
}) {
  const lean = mood === "listening" ? 5 : mood === "thinking" ? -4 : 0;
  const ring = 58 + Math.min(1, level) * 8;
  const sleepy = persona === "will" && mood === "idle";
  const line = { fill: "none", stroke: INK, strokeWidth: 5, strokeLinecap: "round" as const };

  return (
    <svg
      viewBox="0 0 128 128"
      width={size}
      height={size}
      role="img"
      aria-label={`Clueless is ${LABEL[mood]}`}
      className="mascot shrink-0 overflow-visible"
      data-mood={mood}
    >
      {mood === "listening" && (
        <circle
          cx="64"
          cy="68"
          r={ring}
          fill="none"
          stroke={INK}
          strokeWidth={2 + level * 3}
          opacity={0.2 + level * 0.6}
          className="mascot-ring"
        />
      )}
      <g transform={`rotate(${lean} 64 72)`} className={mood === "speaking" ? "mascot-bob" : undefined}>
        <HairBack persona={persona} />
        {/* Ears, then the face */}
        <circle cx="30" cy="74" r="8" fill="white" stroke={INK} strokeWidth="5" />
        <circle cx="98" cy="74" r="8" fill="white" stroke={INK} strokeWidth="5" />
        <circle cx="64" cy="70" r="36" fill="white" stroke={INK} strokeWidth="6" />
        <HairFront persona={persona} />

        {/* Eyebrows */}
        {mood === "smug" ? (
          <>
            <path d="M42 58c5-6 11-7 16-4" {...line} />
            <path d="M72 56h14" {...line} />
          </>
        ) : mood === "thinking" ? (
          <>
            <path d="M42 58l14-3" {...line} />
            <path d="M72 53c5-3 10-3 14 1" {...line} />
          </>
        ) : mood !== "done" ? (
          <>
            <path d={sleepy ? "M42 60h14" : "M42 57c4-4 10-4 14 0"} {...line} />
            <path d={sleepy ? "M72 60h14" : "M72 57c4-4 10-4 14 0"} {...line} />
          </>
        ) : null}

        {/* Eyes */}
        {mood === "enlightened" ? (
          <>
            <polygon
              points={star(50, 70, 8)}
              fill="var(--color-highlight)"
              stroke={INK}
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <polygon
              points={star(78, 70, 8)}
              fill="var(--color-highlight)"
              stroke={INK}
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          </>
        ) : mood === "done" ? (
          <>
            <path d="M43 71c3-5 10-5 13 0" {...line} />
            <path d="M71 71c3-5 10-5 13 0" {...line} />
          </>
        ) : mood === "smug" || sleepy ? (
          // Half-closed: a lid line with the pupil showing under it
          <>
            <path d="M43 69h13M71 69h13" {...line} />
            <circle cx="50" cy="72" r="3.2" fill={INK} />
            <circle cx="78" cy="72" r="3.2" fill={INK} />
          </>
        ) : (
          <>
            <circle cx="50" cy={mood === "thinking" ? 67 : 70} r={mood === "listening" ? 6.5 : 5.5} fill={INK} />
            <circle cx="78" cy={mood === "thinking" ? 67 : 70} r={mood === "listening" ? 6.5 : 5.5} fill={INK} />
          </>
        )}

        {/* Mouth */}
        {mood === "speaking" ? (
          <ellipse cx="64" cy="90" rx="8" ry="6" fill={INK} className="mascot-mouth" />
        ) : mood === "smug" ? (
          <path d="M54 89c8 4 15 2 20-5" {...line} />
        ) : mood === "thinking" ? (
          <path d="M57 91h12" {...line} />
        ) : mood === "listening" ? (
          <ellipse cx="64" cy="90" rx="4" ry="4.5" fill="none" stroke={INK} strokeWidth="4" />
        ) : sleepy ? (
          <path d="M55 88c5 4 13 4 18 0" {...line} />
        ) : (
          // The open smile from the icons
          <path d="M51 85h26c0 9-6 14-13 14s-13-5-13-14Z" fill={INK} />
        )}

        {mood === "thinking" && (
          <g fill="none" stroke={INK} strokeWidth="3">
            <circle cx="106" cy="34" r="3" />
            <circle cx="114" cy="22" r="5" />
          </g>
        )}
      </g>
      {mood === "enlightened" && (
        <g className="mascot-sparkle" fill="var(--color-highlight)" stroke={INK} strokeWidth="2" strokeLinejoin="round">
          <polygon points={star(16, 28, 7)} />
          <polygon points={star(112, 18, 6)} />
          <polygon points={star(116, 106, 5)} />
        </g>
      )}
    </svg>
  );
}
