// "Confidence isn't knowledge": how sure Clueless sounded against how much it actually knew, before
// and after you taught it.

/** "How sure Clueless sounded" against "how right it was": the joke the whole session is built on. */
export default function ConfidenceReveal({
  understanding,
  caught,
  planted,
}: {
  understanding: number;
  caught: number;
  planted: number;
}) {
  const rows = [
    { label: "How sure Clueless sounded", value: 1, bar: "bg-zinc-400", note: "every claim, even the wrong ones" },
    { label: "How much Clueless knew before you", value: 0, bar: "bg-pen", note: "it missed the lecture" },
    {
      label: "How much Clueless understands now",
      value: understanding,
      bar: "bg-tick",
      note: "thanks to your teaching",
    },
  ];
  return (
    <section aria-labelledby="reveal-heading" className="card mb-6 p-5 sm:p-6">
      <h2 id="reveal-heading" className="text-lg font-extrabold tracking-tight">
        Confidence isn&apos;t knowledge
      </h2>
      <ul className="mt-4 flex flex-col gap-4">
        {rows.map((r, i) => (
          <li key={r.label}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-semibold">{r.label}</span>
              <span className="text-xl font-extrabold tabular-nums">{Math.round(r.value * 100)}%</span>
            </div>
            <span className="mt-1.5 block h-3 overflow-hidden rounded-full bg-zinc-200" aria-hidden>
              <span
                className={`fill-bar block h-full rounded-full ${r.bar}`}
                style={{ width: `${Math.max(r.value * 100, r.value ? 2 : 0)}%`, animationDelay: `${i * 250}ms` }}
              />
            </span>
            <span className="mt-1 block text-sm text-zinc-500">{r.note}</span>
          </li>
        ))}
      </ul>
      {planted > 0 && (
        <p className="mt-4 font-hand text-xl text-pen">
          {caught === planted
            ? `You caught all ${planted} of its confident mistakes ✓`
            : `You caught ${caught} of ${planted} confident mistakes`}
        </p>
      )}
    </section>
  );
}
