// Keeps the app shell available offline so the pump plan opens with no signal. Data always comes from the network.
const CACHE = "gr-fuel-log-v50";
const SHELL = ["./", "index.html", "app.css?v=50", "config.js?v=50", "calc.js?v=50", "service.js?v=50", "app.js?v=50", "manifest.webmanifest", "icons/icon-192.png",
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.118.0/dist/umd/supabase.js"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("gr-fuel-log-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.hostname.endsWith("supabase.co")) return;
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok && (url.origin === location.origin || url.hostname === "cdn.jsdelivr.net")) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: url.origin === location.origin && e.request.mode === "navigate" }).then((m) => m || caches.match("index.html"))));
});
