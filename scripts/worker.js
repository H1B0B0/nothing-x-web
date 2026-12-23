// The build prefixes this file with the version and the exact list of static files.
const build = cacheName.slice("nothing-x-".length)

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName)
      // A rolling deployment can serve a worker and a document from different builds.
      const home = await fetch("/index.html", { cache: "reload" })
      if (!home.ok || !(await home.clone().text()).includes(`name="nxw-build" content="${build}"`))
        throw Error("Inconsistent app build")
      await cache.addAll(assets.filter((path) => path !== "/index.html"))
      await cache.put("/index.html", home)
      // Switch only once the entire shell is available. Never navigate a live Bluetooth client.
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Existing windows may still import a lazy chunk from the previous release.
      const old = (await caches.keys()).filter(
        (name) => /^nothing-x-[0-9a-f]{16}$/.test(name) && name !== cacheName,
      )
      await Promise.all(old.slice(0, -1).map((name) => caches.delete(name)))
      await self.clients.claim()
    })(),
  )
})

self.addEventListener("message", (event) => {
  if (event.data === "nxw-build") event.source?.postMessage({ type: "nxw-build", build })
})

self.addEventListener("fetch", (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== "GET" || url.origin !== location.origin) return
  if (url.search && (request.mode !== "navigate" || url.pathname !== "/")) return
  const path = url.pathname === "/" ? "/index.html" : url.pathname
  if (!assets.includes(path)) {
    if (path.startsWith("/assets/"))
      event.respondWith(caches.match(request).then((response) => response ?? fetch(request)))
    return
  }
  event.respondWith(
    caches.open(cacheName).then(async (cache) => (await cache.match(path)) ?? fetch(request)),
  )
})
