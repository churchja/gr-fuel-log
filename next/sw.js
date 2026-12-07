// The version tested at /next/ became GR Fuel Log 50, the main app, on Dec 7, 2026. This replaces its offline worker:
// it clears the old /next/ cache, then removes itself, so /next/ only sends people to the main app.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("grfl-next-")).map((k) => caches.delete(k))))
    .then(() => self.registration.unregister()));
});
