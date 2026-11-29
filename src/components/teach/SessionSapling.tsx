"use client";

// A sapling on the teach page that grows as you explain each idea, so progress shows during the
// session instead of only in the report. Seed → sprout → leaves → small tree with fruit at the end.

/** `done` of `total` ideas explained. Grows smoothly between stages unless motion is reduced. */
export default function SessionSapling({ done, total }: { done: number; total: number }) {
  const p = total ? Math.min(1, done / total) : 0;
  const stem = 6 + p * 34; // stem height in the 56px-tall drawing
  const leaf = (at: number) => Math.max(0, Math.min(1, (p - at) / 0.25));
  const label = `Your session tree: ${done} of ${total} ideas explained`;
  return (
    <div className="flex shrink-0 items-center gap-1.5" title={label}>
      <svg viewBox="0 0 48 56" className="h-11 w-10" role="img" aria-label={label}>
        <ellipse cx="24" cy="52" rx="16" ry="3.5" fill="#8a6a43" opacity="0.35" />
        <path d="M14 52 Q24 46 34 52 Z" fill="#7a5a36" />
        <g className="transition-transform duration-700 ease-out motion-reduce:transition-none">
          <rect
            x="22.75"
            y={51 - stem}
            width="2.5"
            height={stem}
            rx="1.2"
            fill="#5b4126"
            className="transition-all duration-700 ease-out motion-reduce:transition-none"
          />
          {/* Leaves pop in one pair at a time. */}
          {/* The first pair starts part-grown, so even 0 explained shows a seedling, not a bare stub. */}
          {[-0.2, 0.3, 0.55].map((at, i) => {
            const s = leaf(at);
            const y = 47 - (i + 1) * 9;
            return (
              <g key={at} style={{ opacity: s }} className="transition-opacity duration-700">
                <ellipse
                  cx={24 - 6 * s}
                  cy={y}
                  rx={6 * s}
                  ry={3 * s}
                  fill="#3f8a4f"
                  transform={`rotate(-25 ${24 - 6 * s} ${y})`}
                />
                <ellipse
                  cx={24 + 6 * s}
                  cy={y - 2}
                  rx={6 * s}
                  ry={3 * s}
                  fill="#4f9d5d"
                  transform={`rotate(25 ${24 + 6 * s} ${y - 2})`}
                />
              </g>
            );
          })}
          {/* The finished tree: a crown with fruit. */}
          <g style={{ opacity: leaf(0.8) }} className="transition-opacity duration-700">
            <circle cx="24" cy="13" r={12 * leaf(0.8)} fill="#2f7a42" />
            <circle cx="17" cy="17" r={7 * leaf(0.8)} fill="#3f8a4f" />
            <circle cx="31" cy="17" r={7 * leaf(0.8)} fill="#3f8a4f" />
            {p >= 1 && (
              <>
                <circle cx="19" cy="12" r="2" fill="#d9483b" />
                <circle cx="29" cy="15" r="2" fill="#d9483b" />
                <circle cx="24" cy="20" r="2" fill="#d9483b" />
              </>
            )}
          </g>
        </g>
      </svg>
      <span className="text-xs font-semibold text-zinc-500 tabular-nums">
        {done}/{total}
      </span>
    </div>
  );
}
