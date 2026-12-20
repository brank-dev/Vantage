const CACHE = "fitness-tracker-v1";
const SHELL = [
  "./", "./index.html", "./app.js", "./manifest.webmanifest", "./exercise-catalog.json",
  "./vendor/chart.umd.js", "./icons/icon.svg", "./icons/icon.png", "./icons/icon-192.png",
  "./icons/icon-512.png", "./icons/icon-maskable-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((key) => key.startsWith("fitness-tracker-") && key !== CACHE)
      .map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  const pathname = new URL(request.url).pathname;
  if (request.mode === "navigate" && (pathname === new URL("./", self.registration.scope).pathname ||
      pathname === new URL("./index.html", self.registration.scope).pathname)) {
    event.respondWith(fetch(request).then((response) => {
      if (!response.ok) return caches.match("./index.html").then((cached) => cached || response);
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then((cache) => cache.put("./index.html", copy)));
      return response;
    }).catch(() => caches.match("./index.html")));
    return;
  }
  event.respondWith(caches.match(request).then((cached) => {
    if (cached) return cached;
    return fetch(request).then((response) => {
      if (response.ok && request.url.startsWith(self.registration.scope)) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
      }
      return response;
    });
  }));
});
