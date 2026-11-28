import type { VoiceKey } from "@/shared/voices";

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

/** A five-point star centred on (x, y). */
function star(x: number, y: number, r: number) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    return `${x + Math.cos(a) * rr},${y + Math.sin(a) * rr}`;
  });
  return pts.join(" ");
}

/**
 * Clueless, drawn in ink like a doodle in the margin. Each persona has its own hair, the face
 * follows the mood, and the ring around it breathes with the microphone level (0..1).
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
  const ink = "var(--color-ink)";
  const hair = "var(--persona, var(--color-ink))";
  const lean = mood === "listening" ? 5 : mood === "thinking" ? -4 : 0;
  const ring = 54 + Math.min(1, level) * 9;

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
      {/* Mic ring: only while listening, grows with your voice. */}
      {mood === "listening" && (
        <circle
          cx="64"
          cy="66"
          r={ring}
          fill="none"
          stroke={hair}
          strokeWidth={2 + level * 3}
          opacity={0.25 + level * 0.6}
          className="mascot-ring"
        />
      )}
      <g transform={`rotate(${lean} 64 70)`} className={mood === "speaking" ? "mascot-bob" : undefined}>
        {/* Hair, per persona, behind the head. */}
        {persona === "jess" && (
          <>
            <path d="M94 40c14 4 20 20 12 34-3-10-8-16-15-20" fill={hair} stroke={ink} strokeWidth="2.5" />
            <path
              d="M30 52c2-22 18-32 36-32s32 10 34 30c-12-10-28-14-40-10-12 3-22 8-30 12Z"
              fill={hair}
              stroke={ink}
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          </>
        )}
        {persona === "will" && (
          <path
            d="M28 54c-2-22 16-36 36-36s38 12 36 36c-8-6-20-9-36-9s-28 3-36 9Z"
            fill={hair}
            stroke={ink}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        )}
        {persona === "charlie" && (
          <path
            d="M30 52 36 26l10 14 8-22 10 18 10-20 8 22 12-12 2 26c-12-8-24-10-38-10s-26 3-38 10Z"
            fill={hair}
            stroke={ink}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        )}
        {/* Head */}
        <path
          d="M64 30c22 0 38 15 38 38 0 22-16 38-38 38S26 90 26 68c0-23 16-38 38-38Z"
          fill="white"
          stroke={ink}
          strokeWidth="3"
        />
        {persona === "will" && (
          // Beanie band
          <path d="M28 54c10-6 22-9 36-9s28 3 36 9" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />
        )}

        {/* Eyebrows */}
        {mood === "smug" ? (
          <>
            <path d="M42 54c5-6 11-7 16-4" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />
            <path d="M72 52h14" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />
          </>
        ) : mood === "thinking" ? (
          <>
            <path d="M42 54l14-3" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />
            <path d="M72 50c5-3 10-3 14 1" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />
          </>
        ) : mood === "listening" || mood === "enlightened" ? (
          <>
            <path d="M42 50c4-4 10-4 14 0" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />
            <path d="M72 50c4-4 10-4 14 0" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />
          </>
        ) : null}

        {/* Eyes */}
        {mood === "enlightened" ? (
          <>
            <polygon
              points={star(50, 64, 8)}
              fill="var(--color-highlight)"
              stroke={ink}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <polygon
              points={star(78, 64, 8)}
              fill="var(--color-highlight)"
              stroke={ink}
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </>
        ) : mood === "done" ? (
          <>
            <path d="M43 66c3-5 10-5 13 0" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />
            <path d="M71 66c3-5 10-5 13 0" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />
          </>
        ) : mood === "smug" ? (
          <>
            <path d="M43 64h12" stroke={ink} strokeWidth="3" strokeLinecap="round" />
            <circle cx="51" cy="66.5" r="2.6" fill={ink} />
            <path d="M72 64h12" stroke={ink} strokeWidth="3" strokeLinecap="round" />
            <circle cx="80" cy="66.5" r="2.6" fill={ink} />
          </>
        ) : persona === "will" && mood === "idle" ? (
          // Sleepy
          <>
            <path d="M43 65h12M72 65h12" stroke={ink} strokeWidth="3" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="50" cy={mood === "thinking" ? 62 : 65} r={mood === "listening" ? 5.5 : 4} fill={ink} />
            <circle cx="78" cy={mood === "thinking" ? 62 : 65} r={mood === "listening" ? 5.5 : 4} fill={ink} />
          </>
        )}

        {/* Mouth */}
        {mood === "speaking" ? (
          <ellipse cx="64" cy="86" rx="7" ry="5" fill={ink} className="mascot-mouth" />
        ) : mood === "smug" ? (
          <path d="M54 85c8 4 15 2 20-5" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />
        ) : mood === "thinking" ? (
          <path d="M57 87h12" stroke={ink} strokeWidth="3" strokeLinecap="round" />
        ) : mood === "listening" ? (
          <ellipse cx="64" cy="86" rx="3.5" ry="4" fill="none" stroke={ink} strokeWidth="2.5" />
        ) : (
          <path d="M53 83c6 7 16 7 22 0" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />
        )}

        {/* Extras */}
        {mood === "thinking" && (
          <g fill="none" stroke={ink} strokeWidth="2">
            <circle cx="104" cy="34" r="3" />
            <circle cx="112" cy="22" r="5" />
          </g>
        )}
        {persona === "charlie" && mood !== "done" && (
          <path
            d="M106 80l-6 10h6l-4 10 10-14h-6l4-6Z"
            fill="var(--color-highlight)"
            stroke={ink}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        )}
      </g>
      {mood === "enlightened" && (
        <g
          className="mascot-sparkle"
          fill="var(--color-highlight)"
          stroke={ink}
          strokeWidth="1.5"
          strokeLinejoin="round"
        >
          <polygon points={star(18, 28, 7)} />
          <polygon points={star(112, 20, 6)} />
          <polygon points={star(114, 104, 5)} />
        </g>
      )}
    </svg>
  );
}
