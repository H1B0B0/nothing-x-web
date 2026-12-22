import { test, expect, type Page } from "@playwright/test"

async function offer(page: Page, outcome: "accepted" | "dismissed") {
  await page.evaluate((outcome) => {
    const offer = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt: async () => {
        document.body.dataset.prompts = String(Number(document.body.dataset.prompts || 0) + 1)
      },
      userChoice: Promise.resolve({ outcome }),
    })
    window.dispatchEvent(offer)
  }, outcome)
}

test("single click requests the browser prompt and accepted is not installed yet", async ({ page }) => {
  await page.goto("/")
  await offer(page, "accepted")
  await page.getByLabel("Installer", { exact: true }).click()
  const dialog = page.getByRole("dialog")
  await expect(dialog).toContainText("Installation demandée")
  await expect(dialog).not.toContainText("démo")
  await expect(page.locator("body")).toHaveAttribute("data-prompts", "1")
  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")))
  await expect(dialog).toContainText("Application installée")
  await page.keyboard.press("Escape")
  await expect(page.getByLabel("Installer", { exact: true })).toHaveCount(0)
  await expect(page.getByText("Essayer la démo")).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Ajouter un appareil" })).toBeVisible()
})

test("late prompt and cancellation on Chrome Mac, then re-offer", async ({ browser }) => {
  const page = await browser.newPage()
  await page.addInitScript(() => Object.defineProperty(navigator, "platform", { value: "MacIntel" }))
  await page.goto("/")
  await page.getByLabel("Installer", { exact: true }).click()
  await expect(page.getByRole("dialog")).toContainText("Garder dans le Dock")
  await offer(page, "dismissed")
  await page.getByText("Installer l’application").click()
  await expect(page.getByRole("dialog")).toContainText("Installation annulée")
  await expect(page.getByText("Installer l’application")).toHaveCount(0)
  await offer(page, "accepted")
  await page.getByText("Installer l’application").click()
  await expect(page.locator("body")).toHaveAttribute("data-prompts", "2")
  await page.close()
})

test("Android instructions fit the small screen and never lead to simulated data", async ({
  browser,
}) => {
  const page = await browser.newPage({
    userAgent: "Mozilla/5.0 (Linux; Android 15) Chrome/145.0.0.0 Mobile Safari/537.36",
    viewport: { width: 320, height: 680 },
    isMobile: true,
  })
  await page.goto("/")
  await page.getByLabel("Installer", { exact: true }).click()
  const dialog = page.getByRole("dialog")
  await expect(dialog).toContainText("Ajouter à l’écran d’accueil")
  await expect(dialog).not.toContainText("démo")
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await page.close()
})

test("installed app routes shortcut launches without reloading the current session", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "getInstalledRelatedApps", {
      value: async () => [{ platform: "webapp" }],
    })
    Object.defineProperty(window, "launchQueue", {
      value: {
        setConsumer(callback: (opts: { targetURL: string }) => void) {
          window.addEventListener("launch-test", () =>
            callback({ targetURL: location.origin + "/#settings" }),
          )
        },
      },
    })
  })
  await page.goto("/")
  await expect(page.getByRole("button", { name: "Ajouter un appareil" })).toBeVisible()
  await expect(page.getByLabel("Installer", { exact: true })).toHaveCount(0)
  await page.evaluate(() => window.dispatchEvent(new Event("launch-test")))
  await expect(page.getByRole("dialog", { name: "Réglages" })).toBeVisible()
  await page.getByText("État de l’application").click()
  await expect(page.getByRole("dialog")).toContainText("Interface disponible hors connexion")
})

test("search metadata and help are available before JavaScript", async ({ browser, request }) => {
  const page = await browser.newPage({ javaScriptEnabled: false })
  await page.goto("/")
  await expect(page.locator("link[rel=canonical]")).toHaveAttribute("href", "https://nothing-x.com/")
  await expect(page.getByRole("heading", { name: /Nothing X Web/ })).toBeVisible()
  const data = JSON.parse(await page.locator('script[type="application/ld+json"]').innerText())
  expect(data["@graph"][1].url).toBe("https://nothing-x.com/")
  expect(await (await request.get("/robots.txt")).text()).toContain(
    "Sitemap: https://nothing-x.com/sitemap.xml",
  )
  expect(await (await request.get("/sitemap.xml")).text()).toContain("<loc>https://nothing-x.com/</loc>")
  await page.close()
})

test("browser validates the app manifest, screenshots, icons and offline launch", async ({
  page,
  context,
}) => {
  await page.goto("/")
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  const dev = await context.newCDPSession(page)
  expect((await dev.send("Page.getAppManifest")).errors).toEqual([])
  // Playwright's default temporary context is incognito. The real install
  // is exercised separately in an isolated persistent Chromium profile.
  const { installabilityErrors } = await dev.send("Page.getInstallabilityErrors")
  expect(installabilityErrors.filter((entry) => entry.errorId !== "in-incognito")).toEqual([])
  const dimensions = await page.evaluate(async () => {
    const app = await (await fetch("/manifest.webmanifest")).json()
    return Promise.all(
      [...app.icons, ...app.screenshots].map(async (file) => {
        const image = new Image()
        image.src = file.src
        await image.decode()
        return image.naturalWidth + "x" + image.naturalHeight === file.sizes
      }),
    )
  })
  expect(dimensions).toEqual([true, true, true, true, true])
  await context.setOffline(true)
  await page.goto("/?utm_source=install#settings")
  await expect(page.getByRole("dialog", { name: "Réglages" })).toBeVisible()
})

test("Windows Edge offers the correct installation and pinning instructions", async ({ browser }) => {
  const page = await browser.newPage({
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/145.0.0.0 Safari/537.36 Edg/145.0.0.0",
  })
  await page.addInitScript(() => Object.defineProperty(navigator, "platform", { value: "Win32" }))
  await page.goto("/")
  await page.getByLabel("Installer", { exact: true }).click()
  const dialog = page.getByRole("dialog")
  await expect(dialog).toContainText("Dans Edge")
  await expect(dialog).toContainText("barre des tâches")
  await page.close()
})
