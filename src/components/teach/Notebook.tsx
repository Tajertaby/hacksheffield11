// Clueless's handwritten notes of what it has learned. Its planted mistake appears with a question
// mark and is struck through when the student corrects it.

/** One line in the notebook: a fact Clueless picked up, or its planted mistake. */
export interface Note {
  id: string;
  text: string;
  kind: "fact" | "mistake";
  /** A mistake the student caught: struck through, with the correction written beside it. */
  crossed?: boolean;
  fix?: string;
}

/**
 * Clueless's own scribbled notes: what it has picked up from you so far. Its planted mistake
 * shows up with a question mark, and gets struck through in red pen once you correct it.
 */
export default function Notebook({ notes, name }: { notes: Note[]; name: string }) {
  return (
    <section
      aria-labelledby="notebook-heading"
      className="ruled wood-frame flex min-h-0 flex-1 flex-col overflow-hidden"
      translate="no"
    >
      <h2 id="notebook-heading" className="ps-[5.25rem] pt-3 pb-1 text-sm font-semibold text-zinc-500">
        {name}&apos;s notes
      </h2>
      {notes.length === 0 ? (
        <p className="ps-[5.25rem] pe-4 pb-4 font-hand text-lg leading-8 text-zinc-400">
          nothing yet… explain something!
        </p>
      ) : (
        <ol className="min-h-0 flex-1 overflow-y-auto ps-[5.25rem] pe-4 pb-4 font-hand text-lg leading-8 text-ink">
          {notes.map((n) => (
            <li key={n.id} className="note-in">
              {n.kind === "mistake" ? (
                <>
                  <span className={n.crossed ? "text-zinc-400 line-through decoration-pen decoration-2" : ""}>
                    {n.text}
                  </span>
                  {!n.crossed && <span className="ms-1 font-bold text-pen">?</span>}
                  {n.crossed && (
                    <span className="block text-pen">✗ wrong! {n.fix ? <>→ {n.fix}</> : "you corrected me"}</span>
                  )}
                </>
              ) : (
                <>• {n.text}</>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
