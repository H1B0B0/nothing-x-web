import { once } from "node:events"
import { readdirSync, readFileSync } from "node:fs"
import { createServer } from "node:http"
import { extname, join, relative } from "node:path"
import { expect, test } from "@playwright/test"

const types: Record<string, string> = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".html": "text/html; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
}

test.use({
  userAgent: "Mozilla/5.0 (Linux; Android 15) Chrome/145.0.0.0 Mobile Safari/537.36",
  viewport: { width: 360, height: 740 },
  isMobile: true,
})

test("an installed Android PWA keeps its open session until reload and updates offline", async ({
  context,
  page,
}) => {
  // Serve two builds on the same origin without modifying dist or the shared preview server.
  const files = new Map<string, Buffer>()
  for (const entry of readdirSync("dist", { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const path = join(entry.parentPath, entry.name)
    files.set("/" + relative("dist", path).replaceAll("\\", "/"), readFileSync(path))
  }
  const first = files
    .get("/sw.js")
    ?.toString()
    .match(/nothing-x-([a-f0-9]{16})/)?.[1]
  if (!first) throw Error("Missing build ID in dist/sw.js")
  const second = "0123456789abcdef"
  expect(first).not.toBe(second)
  const server = createServer((request, response) => {
    const path = new URL(request.url!, "http://127.0.0.1").pathname
    const file = path === "/" ? "/index.html" : path
    const data = files.get(file)
    if (!data) return response.writeHead(404).end()
    response.writeHead(200, {
      "Content-Type": types[extname(file)] ?? "application/octet-stream",
      "Cache-Control": "no-cache",
    })
    response.end(data)
  })
  server.listen(0, "127.0.0.1")
  try {
    await once(server, "listening")
    const address = server.address()
    if (!address || typeof address === "string") throw Error("Missing loopback server address")
    const url = "http://127.0.0.1:" + address.port + "/#install"
    const meta = 'meta[name="nxw-build"]'
    await context.addInitScript(() => {
      const match = window.matchMedia.bind(window)
      window.matchMedia = (query) => match(query.includes("display-mode: standalone") ? "all" : query)
    })
    await page.goto(url)
    await expect(page.locator(meta)).toHaveAttribute("content", first)
    await expect(page.getByText("Application ouverte")).toBeVisible()
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    await page.evaluate(() => (document.body.dataset.session = "active"))

    const check = page.getByRole("button", { name: "Vérifier les mises à jour" })
    const reload = page.getByRole("button", { name: "Recharger l’application" })
    await check.click()
    await expect(page.getByText("L’application est à jour.")).toBeVisible()
    await expect(reload).toHaveCount(0)

    // During a rolling deployment the worker might arrive before the matching HTML.
    const publish = (file: string) =>
      files.set(file, Buffer.from(files.get(file)!.toString().replaceAll(first, second)))
    publish("/sw.js")
    const failed = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready
      const result = new Promise<string>((resolve) => {
        registration.addEventListener(
          "updatefound",
          () => {
            const worker = registration.installing!
            worker.addEventListener("statechange", () => {
              if (worker.state === "redundant" || worker.state === "activated") resolve(worker.state)
            })
          },
          { once: true },
        )
      })
      await registration.update()
      return result
    })
    expect(failed).toBe("redundant")
    await expect(page.locator("body")).toHaveAttribute("data-session", "active")
    await expect(reload).toHaveCount(0)

    publish("/index.html")
    await check.click()
    await expect(reload).toBeVisible({ timeout: 15_000 })
    const fresh = await context.newPage()
    await fresh.goto(url)
    await expect(fresh.locator(meta)).toHaveAttribute("content", second)
    await expect(fresh.getByText("Application ouverte")).toBeVisible()
    await fresh.close()
    await page.bringToFront()
    await expect(page.locator(meta)).toHaveAttribute("content", first)
    await expect(page.locator("body")).toHaveAttribute("data-session", "active")
    await reload.click()
    await expect(page.locator(meta)).toHaveAttribute("content", second)
    await expect(page).toHaveURL(url)
    await expect(page.getByText("Application ouverte")).toBeVisible()
    await expect(reload).toHaveCount(0)

    await context.setOffline(true)
    const offline = await context.newPage()
    expect((await offline.goto(url))?.fromServiceWorker()).toBe(true)
    await expect(offline.locator(meta)).toHaveAttribute("content", second)
    await expect(offline.getByText("Application ouverte")).toBeVisible()
  } finally {
    server.close()
    server.closeAllConnections()
  }
})
