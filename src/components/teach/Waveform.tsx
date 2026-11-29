// Microphone level bars while the student speaks, so they can see they're being heard.

/** Live microphone bars. Without live levels (e.g. iOS), the bars ripple on their own. */
export default function Waveform({ bars, live }: { bars: number[]; live: boolean }) {
  return (
    <div className="flex h-8 items-center gap-[3px]" aria-hidden>
      {bars.map((v, i) => (
        <span
          key={i}
          className={`w-[3px] rounded-full bg-ink ${live ? "" : "waveform-idle"}`}
          style={live ? { height: `${Math.max(12, v * 100)}%` } : { animationDelay: `${(i % 6) * 90}ms` }}
        />
      ))}
    </div>
  );
}
