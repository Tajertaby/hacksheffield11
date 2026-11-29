"use client";

// Registers the service worker that caches pages and study packs for offline use.

import { useEffect } from "react";

/** Registers /sw.js in production builds only (a service worker would fight dev-mode hot reload). */
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_DISABLE_SW === "true") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      /* offline support is best-effort */
    });
  }, []);
  return null;
}
