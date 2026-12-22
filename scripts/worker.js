// The build prefixes this file with the version and the exact list of static files.
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(assets)))
})
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith("nothing-x-") && name !== cacheName) await caches.delete(name)
      }
      await self.clients.claim()
    })(),
  )
})
self.addEventListener("fetch", (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== "GET" || url.origin !== location.origin) return
  if (url.search && (request.mode !== "navigate" || url.pathname !== "/")) return
  const path = url.pathname === "/" ? "/index.html" : url.pathname
  if (!assets.includes(path)) return
  event.respondWith(
    caches.open(cacheName).then(async (cache) => (await cache.match(path)) ?? fetch(request)),
  )
})
