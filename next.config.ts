import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Mastra loads native modules the bundler can't bundle (per Mastra's Next.js guide).
  serverExternalPackages: ["@mastra/*"],
  partialPrefetching: true,
  async redirects() {
    return [{ source: "/teach/demo-hash-maps/:path*", destination: "/current-lesson", permanent: true }];
  },
  // The service worker must never be served stale, or offline fixes won't reach users.
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
