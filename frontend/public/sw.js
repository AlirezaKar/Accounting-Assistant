const CACHE_NAME = "accounting-assistant-v1";
const STATIC_ASSETS = [
  "/",
  "/index.html",
  "/assets/index-Bl3aW9W5.js",
  "/assets/index-zMzLuS1p.css",
];

const API_ENDPOINTS = [
  "/api/health",
  "/api/profiles",
  "/api/transactions",
  "/api/goals",
  "/api/cms",
  "/api/currencies",
  "/api/settings",
];

// Install event - cache static assets
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS);
    })
  );
  self.skipWaiting();
});

// Activate event - clean up old caches
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );
    })
  );
  self.clients.claim();
});

// Fetch event - serve from cache, fallback to network
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Cache API requests
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) => {
        return fetch(request)
          .then((response) => {
            // Only cache successful GET requests
            if (response.ok && request.method === "GET") {
              cache.put(request, response.clone());
            }
            return response;
          })
          .catch(() => {
            // Offline - try cache
            return cache.match(request).then((cached) => {
              if (cached) return cached;
              return new Response(
                JSON.stringify({ error: "offline", message: "No network connection" }),
                { status: 503, headers: { "Content-Type": "application/json" } }
              );
            });
          });
      })
    );
    return;
  }

  // Cache static assets
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok) {
          const cloned = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, cloned));
        }
        return response;
      });
    })
  );
});

// Background sync for offline mutations
self.addEventListener("sync", (event) => {
  if (event.tag === "sync-transactions") {
    event.waitUntil(syncPendingTransactions());
  }
});

async function syncPendingTransactions() {
  const cache = await caches.open(CACHE_NAME);
  // In a full implementation, we'd store pending mutations in IndexedDB
  // and replay them when back online
}