const CACHE_NAME = "accounting-assistant-ios-v69";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./css/styles.css?v=6.9",
  "./js/icons.js?v=1.0",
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
  "./js/features/transaction-form.js?v=1.1",
  "./js/features/transaction-editor.js?v=1.0",
  "./js/features/transaction-calendar.js?v=1.0",
  "./js/features/transaction-list.js?v=1.2",
  "./js/features/backup.js?v=1.0",
  "./js/features/bank-cards.js?v=1.2",
  "./js/features/goals.js?v=1.1",
  "./js/features/motivation.js?v=1.3",
  "./js/features/onboarding.js?v=1.1",
  "./js/features/weekly-review.js?v=1.1",
  "./js/features/sms-import.js?v=1.0",
  "./js/features/dashboard.js?v=1.2",
  "./js/features/settings.js?v=1.2",
  "./js/features/platform-layout.js?v=1.0",
  "./js/features/more.js?v=1.1",
  "./js/features/donut.js?v=1.0",
  "./js/features/transaction-cards.js?v=1.1",
  "./js/features/sheet.js?v=1.0",
  "./js/app.js?v=7.0",
  "./assets/icon.svg",
  "./assets/ui-icons.svg?v=1.0",
  "./assets/bank-karafarin-mark.png",
  "./assets/bank-melli.png",
  "./assets/bank-blu.png",
  "./assets/copy-icon.png"
];

const CACHE_PREFIX = "accounting-assistant-ios-v";

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(ASSETS);
    await self.skipWaiting();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const previous = (await caches.keys())
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .sort((a, b) => Number(b.slice(CACHE_PREFIX.length)) - Number(a.slice(CACHE_PREFIX.length)));
    // A tab may still be using the previous release while the new worker claims it.
    await Promise.all(previous.slice(1).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(CACHE_NAME);
      return (await cache.match("./index.html")) || Response.error();
    }));
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    if (url.searchParams.has("v")) {
      const previous = await caches.match(request);
      if (previous) return previous;
    }
    return fetch(request);
  })());
});
