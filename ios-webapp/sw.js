const CACHE_NAME = "accounting-assistant-ios-v71";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./css/styles.css?v=6.10",
  "./js/ui-icons.js?v=1.0",
  "./js/i18n.js?v=5.9",
  "./js/store.js?v=3.5",
  "./js/currency-converter.js?v=1.1",
  "./js/secure-storage.js?v=2.1",
  "./js/store-models.js?v=1.0",
  "./js/jalali-picker.js?v=2.1",
  "./js/biometric.js?v=1.0",
  "./js/motivation.js?v=1.2",
  "./js/bank-cards.js?v=1.1",
  "./js/features/appearance.js?v=1.0",
  "./js/features/notices.js?v=1.0",
  "./js/features/form-controls.js?v=1.0",
  "./js/features/converter.js?v=1.1",
  "./js/features/security.js?v=1.1",
  "./js/features/bank-sms.js?v=1.0",
  "./js/features/category-report.js?v=1.1",
  "./js/features/catalog.js?v=1.0",
  "./js/features/profiles.js?v=1.1",
  "./js/features/support.js?v=1.0",
  "./js/features/transaction-labels.js?v=1.0",
  "./js/features/transaction-form.js?v=1.0",
  "./js/features/transaction-editor.js?v=1.0",
  "./js/features/transaction-calendar.js?v=1.0",
  "./js/features/transaction-list.js?v=1.2",
  "./js/features/backup.js?v=1.0",
  "./js/features/bank-cards.js?v=1.1",
  "./js/features/goals.js?v=1.1",
  "./js/features/motivation.js?v=1.1",
  "./js/features/onboarding.js?v=1.1",
  "./js/features/weekly-review.js?v=1.1",
  "./js/features/sms-import.js?v=1.1",
  "./js/features/dashboard.js?v=1.2",
  "./js/features/settings.js?v=1.2",
  "./js/features/platform-layout.js?v=1.1",
  "./js/features/more.js?v=1.2",
  "./js/features/donut.js?v=1.0",
  "./js/features/transaction-cards.js?v=1.0",
  "./js/features/sheet.js?v=1.0",
  "./js/app.js?v=6.10",
  "./assets/icon.svg",
  "./assets/bank-karafarin-mark.png",
  "./assets/bank-melli.png",
  "./assets/bank-blu.png",
  "./assets/ui-icons.svg?v=1"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

// The page asks for this when it sees a new worker waiting, so the update takes
// over on the spot instead of at some later launch.
self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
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
  // The feedback API is live data, never a cached page: a failed lookup must
  // not fall back to index.html.
  try {
    if (new URL(event.request.url).pathname.startsWith("/api/")) return;
  } catch (_) {}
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
