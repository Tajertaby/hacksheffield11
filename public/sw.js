// Clueless service worker: makes the app load and run with no connection ("Off The Grid").
// - Pages: network-first with a short timeout (venue WiFi is flaky), falling back to cache, then /offline.
// - /_next/static and icons: cache-first (file names are content-hashed).
// - API calls are never cached: the app falls back to its on-device engine instead.
// Registered only in production builds (see ServiceWorkerRegister).

const VERSION = "v1";
const PAGES = `clueless-pages-${VERSION}`;
const STATIC = `clueless-static-${VERSION}`;
const PRECACHE = ["/", "/upload", "/offline", "/teach/demo-hash-maps"];
const PRECACHE_FILES = ["/manifest.webmanifest", "/icon.svg"];
const NETWORK_TIMEOUT_MS = 4000;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const st = await caches.open(STATIC);
      await Promise.all(PRECACHE_FILES.map((u) => st.add(u).catch(() => {})));
      await Promise.all(PRECACHE.map(cachePage));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([PAGES, STATIC]);
      for (const k of await caches.keys()) if (!keep.has(k)) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

// The app asks us to cache pages it will need offline (e.g. /teach/<id> after an upload).
self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "cache-pages" && Array.isArray(data.urls)) {
    event.waitUntil(Promise.all(data.urls.map(cachePage)));
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (url.pathname.startsWith("/_next/static/") || /\.(?:svg|png|ico|webp|woff2?|webmanifest)$/.test(url.pathname)) {
    event.respondWith(cacheFirst(req));
  } else if (req.mode === "navigate") {
    event.respondWith(pageNetworkFirst(req));
  }
  // Everything else (incl. RSC payloads for client-side navigation) goes straight to the network.
  // If that fails, Next falls back to a full page load, which the navigate handler serves from cache.
});

/** Fetch a page, cache its HTML, and cache every /_next/static asset it references. */
async function cachePage(path) {
  try {
    const res = await fetch(path, { credentials: "same-origin" });
    if (!res.ok) return;
    await (await caches.open(PAGES)).put(path, res.clone());
    const html = await res.text();
    const assets = [...new Set(html.match(/\/_next\/static\/[^"'\s\\)]+/g) || [])];
    const st = await caches.open(STATIC);
    await Promise.all(
      assets.map(async (a) => {
        if (await st.match(a)) return;
        const r = await fetch(a).catch(() => null);
        if (r && r.ok) await st.put(a, r);
      }),
    );
  } catch {
    /* offline during precache: try again next time */
  }
}

async function cacheFirst(req) {
  const st = await caches.open(STATIC);
  const hit = await st.match(req, { ignoreSearch: true });
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (res.ok) st.put(req, res.clone());
    return res;
  } catch {
    return Response.error();
  }
}

async function pageNetworkFirst(req) {
  const pages = await caches.open(PAGES);
  const key = new URL(req.url).pathname;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), NETWORK_TIMEOUT_MS);
  try {
    const res = await fetch(req, { signal: ctrl.signal });
    clearTimeout(timer);
    if (res.ok) pages.put(key, res.clone());
    return res;
  } catch {
    clearTimeout(timer);
    return (
      (await pages.match(key)) ||
      (await pages.match("/offline")) ||
      new Response("<h1>You're offline</h1>", { status: 503, headers: { "content-type": "text/html" } })
    );
  }
}
