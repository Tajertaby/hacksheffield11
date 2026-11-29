"use client";

// "Share result" on the gap report. Uses the phone's share sheet when there is one, else copies the
// link. The link only holds the title and two numbers (see lib/share.ts), never the report itself.

import { useState } from "react";
import { encodeResult, resultLine, type SharedResult } from "@/lib/share";

/** One button; says "Link copied" for a moment after copying. */
export default function ShareResult({ result }: { result: SharedResult }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = `${window.location.origin}/share/${encodeResult(result)}`;
    const text = `I taught "${result.title}" to Clueless. ${resultLine(result)}. Can you catch its mistakes?`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Clueless", text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* share sheet closed, or clipboard blocked */
    }
  }

  return (
    <button type="button" onClick={() => void share()} className="btn btn-secondary">
      <span aria-live="polite">{copied ? "Link copied ✓" : "Share result"}</span>
    </button>
  );
}
