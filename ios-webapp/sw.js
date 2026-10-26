const CACHE_NAME = "accounting-assistant-ios-v30";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./css/styles.css?v=3.9",
  "./js/i18n.js?v=3.6",
  "./js/store.js?v=3.0",
  "./js/secure-storage.js?v=2.0",
  "./js/jalali-picker.js?v=2.0",
  "./js/biometric.js?v=1.0",
  "./js/app.js?v=3.7",
  "./assets/icon.svg",
  "./assets/copy-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      )
    )
  );
  self.clients.claim();
});

// Network-first strategy with offline cache fallback so Vercel updates appear immediately
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request)
      .then((networkResp) => {
        if (networkResp && networkResp.status === 200 && networkResp.type === "basic") {
          const copy = networkResp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
        }
        return networkResp;
      })
      .catch(() =>
        caches.match(event.request).then((cached) => cached || caches.match("./index.html"))
      )
  );
});
