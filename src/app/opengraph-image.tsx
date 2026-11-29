// The preview card shown when someone shares a Clueless link (Devpost, Discord, WhatsApp, X...).
// Built at build time, so it costs nothing per request.

import { ImageResponse } from "next/og";

/** Alt text for the preview image. */
export const alt = "Clueless: teach the lecture to a classmate who missed it";
/** The size most sites expect for a large link preview. */
export const size = { width: 1200, height: 630 };
/** Served as a PNG. */
export const contentType = "image/png";

/** The app icon next to the name and a one-line pitch. */
export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        gap: 64,
        padding: "0 96px",
        background: "#faf7f0",
        color: "#111",
      }}
    >
      <div
        style={{
          width: 260,
          height: 260,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 56,
          background: "#000",
          color: "#fff",
          fontSize: 170,
          fontWeight: 800,
        }}
      >
        ?
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={{ fontSize: 96, fontWeight: 800, letterSpacing: -2 }}>Clueless</div>
        <div style={{ fontSize: 40, lineHeight: 1.3, color: "#444", maxWidth: 680 }}>
          Teach the lecture to a classmate who missed it, and catch the mistakes it makes.
        </div>
      </div>
    </div>,
    size,
  );
}
