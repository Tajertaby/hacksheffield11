// The preview card for a shared result: the lecture, mistakes caught and the score, drawn from the
// numbers in the link. A damaged link falls back to the plain Clueless card.

import { ImageResponse } from "next/og";
import { decodeResult } from "@/lib/share";

/** Alt text for the preview image. */
export const alt = "A Clueless result card";
/** The size most sites expect for a large link preview. */
export const size = { width: 1200, height: 630 };
/** Served as a PNG. */
export const contentType = "image/png";

/** Big numbers first, since previews are often seen small. */
export default async function ShareImage({ params }: { params: Promise<{ code: string }> }) {
  const result = decodeResult((await params).code);
  const stat = (label: string, value: string) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <div style={{ fontSize: 96, fontWeight: 800, color: "#1f3d2b" }}>{value}</div>
      <div style={{ fontSize: 32, color: "#555" }}>{label}</div>
    </div>
  );
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "64px 80px",
        background: "#faf7f0",
        color: "#111",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
        <div
          style={{
            width: 72,
            height: 72,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 18,
            background: "#000",
            color: "#fff",
            fontSize: 48,
          }}
        >
          ?
        </div>
        <div style={{ fontSize: 40, fontWeight: 800 }}>Clueless</div>
      </div>
      {result ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 40 }}>
          <div
            style={{ fontSize: 52, lineHeight: 1.2, maxWidth: 1040 }}
          >{`I taught “${result.title}” to Clueless`}</div>
          <div style={{ display: "flex", gap: 120 }}>
            {stat(result.planted ? "mistakes caught" : "no mistakes planted", `${result.caught}/${result.planted}`)}
            {stat("understood", `${result.score}%`)}
          </div>
        </div>
      ) : (
        <div style={{ fontSize: 52 }}>Teach the lecture to a classmate who missed it.</div>
      )}
      <div style={{ fontSize: 30, color: "#555" }}>Can you catch its mistakes?</div>
    </div>,
    size,
  );
}
