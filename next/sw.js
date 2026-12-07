// The next version's own offline cache. It lives under /next/ and never touches the live app's cache (gr-fuel-log-*).
const CACHE = "grfl-next-n1";
const SHELL = ["./", "index.html", "app.css?v=n1", "../config.js?v=49", "calc.js?v=n1", "service.js?v=n1", "app.js?v=n1", "manifest.webmanifest", "../icons/icon-192.png",
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.118.0/dist/umd/supabase.js"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("grfl-next-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.hostname.endsWith("supabase.co")) return;
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok && (url.origin === location.origin || url.hostname === "cdn.jsdelivr.net")) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: url.origin === location.origin && e.request.mode === "navigate" }).then((m) => m || caches.match("index.html"))));
});
