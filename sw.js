const CACHE_NAME = "turboload-pwa-v5";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json"
];

// Install: cache core shell and activate immediately
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS))
  );
  self.skipWaiting();
});

// Activate: remove all older caches and take control immediately
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

// Fetch: bypass backend/external APIs, use Network-First for pages (supports Share Target query params)
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Never intercept backend APIs (Render, localhost/Termux) or third-party hosts
  if (
    url.origin !== self.location.origin ||
    url.hostname.includes("onrender.com") ||
    url.hostname === "127.0.0.1" ||
    url.hostname === "localhost" ||
    url.pathname.startsWith("/api/")
  ) {
    return;
  }

  // Network-First for HTML navigations so UI updates load immediately
  if (req.mode === "navigate" || req.destination === "document") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put("./index.html", copy));
          }
          return res;
        })
        .catch(() =>
          caches.match("./index.html", { ignoreSearch: true }).then((cached) => cached || caches.match("./"))
        )
    );
    return;
  }

  // Stale-While-Revalidate for static same-origin assets (manifest, icons, etc.)
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
