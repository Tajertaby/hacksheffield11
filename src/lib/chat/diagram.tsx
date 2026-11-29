// Draws a simple step-by-step diagram as a PNG. Ask AI uses it when a student asks for a diagram
// and the image model isn't available.

import { ImageResponse } from "next/og";
/** Renders a title and numbered steps to an image, entirely on the server. */
export async function drawSequence(title: string, steps: string[]) {
  const image = new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        backgroundColor: "#fffaf0",
        color: "#202924",
        display: "flex",
        flexDirection: "column",
        padding: 42,
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", fontSize: 34, marginBottom: 20 }}>{title}</div>
      {steps.map((step, i) => (
        <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          {i > 0 && <div style={{ fontSize: 24 }}>↓</div>}
          <div
            style={{
              display: "flex",
              width: "100%",
              backgroundColor: "#ddede2",
              border: "2px solid #427259",
              borderRadius: 12,
              padding: "12px 20px",
              fontSize: 23,
            }}
          >
            {step}
          </div>
        </div>
      ))}
    </div>,
    { width: 880, height: 150 + steps.length * 125 },
  );
  return new Uint8Array(await image.arrayBuffer());
}
