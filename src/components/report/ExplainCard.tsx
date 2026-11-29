"use client";

// "Explain it my way" for one idea on the report.

import { useState } from "react";
import type { Concept } from "@/shared/contract";
import { explainConcept } from "@/shared/explanation";
/**
 * Fetches an explanation shaped by the student's profile; works on the device for offline sessions.
 */
export default function ExplainCard({
  sessionId,
  concept,
  onDevice,
}: {
  sessionId: string;
  concept: Concept;
  onDevice: boolean;
}) {
  const [answer, setAnswer] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <div className="mt-3">
      <button
        className="btn"
        disabled={busy}
        aria-expanded={!!answer}
        onClick={async () => {
          if (answer) {
            setAnswer("");
            return;
          }
          setBusy(true);
          try {
            if (onDevice) {
              setAnswer(explainConcept(concept, null));
              return;
            }
            const r = await fetch("/api/explain?" + new URLSearchParams({ sessionId, conceptId: concept.id }));
            if (!r.ok) throw Error();
            setAnswer((await r.json()).explanation);
          } catch {
            setAnswer(explainConcept(concept, null));
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Loading…" : "Explain it my way"}
      </button>
      <p className="whitespace-pre-line" role="status">
        {answer}
      </p>
    </div>
  );
}
