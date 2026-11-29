"use client";

// Last resort, for a crash in the root layout itself (header, footer, scenery). It replaces the whole
// document, so it brings its own <html> and keeps to inline styles in case the stylesheet is the problem.

import { useEffect } from "react";

/** A bare page with a retry button, which re-fetches and re-renders the whole app. */
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => console.error(error), [error]);

  return (
    <html lang="en">
      <title>Something went wrong · Clueless</title>
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          fontFamily: "system-ui, -apple-system, sans-serif",
          background: "#faf7f0",
          color: "#111",
        }}
      >
        <main style={{ maxWidth: 480 }}>
          <h1 style={{ fontSize: 28, margin: "0 0 12px" }}>Clueless hit a snag</h1>
          <p style={{ margin: "0 0 20px", color: "#444", lineHeight: 1.5 }}>
            The app couldn&apos;t load. Trying again usually fixes it, and your saved lectures are safe.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              minHeight: 44,
              padding: "0 20px",
              border: 0,
              borderRadius: 10,
              background: "#000",
              color: "#fff",
              fontSize: 16,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
          {error.digest && (
            <p style={{ marginTop: 16, fontSize: 12, color: "#666" }}>Error reference: {error.digest}</p>
          )}
        </main>
      </body>
    </html>
  );
}
