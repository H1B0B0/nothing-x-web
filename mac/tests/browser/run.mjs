import { spawn } from "node:child_process"
import { once } from "node:events"
import { chromium, expect } from "@playwright/test"
import { mockSerial } from "../../../tests/mockSerial.ts"

// Use this build under the production origin without visiting the live site.
const site = "https://nothing-x.com"
const browser = await chromium.launch({ channel: "chrome" })
const native = spawn(process.argv[2], [], { stdio: ["ignore", "pipe", "inherit"] })
try {
  const [data] = await once(native.stdout, "data", { signal: AbortSignal.timeout(6000) })
  const page = await browser.newPage({ baseURL: site, serviceWorkers: "block" })
  await page.context().grantPermissions(["local-network-access"], { origin: site })
  await page.route("**/*", (route) => {
    const { origin, pathname } = new URL(route.request().url())
    if (origin !== site || !/^\/[A-Za-z0-9._/-]*$/.test(pathname)) return route.abort()
    return route.fulfill({ path: "dist" + (pathname === "/" ? "/index.html" : pathname) })
  })
  page.on("pageerror", (error) => console.error(error.message))
  page.on("websocket", (socket) => socket.on("socketerror", (error) => console.error(error)))
  await mockSerial(page)
  await page.goto("/#model=B173")
  await page.getByRole("button", { name: "Connecter", exact: true }).click()
  const button = page.getByRole("button", { name: "Transparence" })
  await expect(button).toHaveAttribute("aria-pressed", "false")
  await page.getByLabel("Réglages", { exact: true }).click()
  await page.getByText("Barre des menus Mac").click()
  await page.getByLabel("Code d’association").fill(data.toString().trim())
  await page.getByText("Associer", { exact: true }).click()
  await expect(page.getByText("Menu connecté")).toBeVisible({ timeout: 10000 })
  await page.getByRole("button", { name: "Fermer", exact: true }).click()
  await expect(button).toHaveAttribute("aria-pressed", "true")
  await expect(button).toHaveAttribute("aria-busy", "false")
  console.log("Chrome paired with the macOS listener and applied Transparency to the simulated Ear (3).")
} finally {
  native.kill()
  await browser.close()
}
