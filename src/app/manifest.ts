// The web app manifest, so Clueless can be added to a phone's home screen and opened full-screen.

import type { MetadataRoute } from "next";

/** Name, colours and icons for installing the app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Clueless: teach it to learn it",
    short_name: "Clueless",
    description: "Explain your lecture out loud to a classmate who missed it. Works offline.",
    start_url: "/",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
