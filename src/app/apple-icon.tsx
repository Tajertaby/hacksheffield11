// The home-screen icon for iPhones and iPads. Safari ignores the SVG in the manifest, so without a
// PNG here "Add to Home Screen" shows a blurry screenshot of the page instead.

import { ImageResponse } from "next/og";

/** Apple's recommended touch icon size. */
export const size = { width: 180, height: 180 };
/** Served as a PNG, which is what iOS expects. */
export const contentType = "image/png";

/** The same black "?" as the app icon. iOS rounds the corners itself, so the square is left square. */
export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#000",
        color: "#fff",
        fontSize: 120,
        fontWeight: 800,
      }}
    >
      ?
    </div>,
    size,
  );
}
