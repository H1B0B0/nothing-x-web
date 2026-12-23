import { expect, test, type Page } from "@playwright/test"
import { mockSerial } from "./mockSerial"

async function home(page: Page) {
  await expect(page.getByRole("heading", { name: "Aucun appareil connecté" })).toBeVisible()
  await expect(page.locator("main").getByText(/Mode démo|[0-9]+%|Transparence/)).toHaveCount(0)
  await expect(page.getByLabel("Mini-fenêtre")).toHaveCount(0)
}

async function demo(page: Page) {
  await page.getByRole("button", { name: "Essayer la démo" }).click()
  await expect(page.getByText("Mode démo")).toBeVisible()
}

async function connect(page: Page) {
  await page.getByRole("button", { name: "Ajouter un appareil" }).click()
  await page.getByRole("button", { name: /B173/ }).click()
  await page.getByRole("button", { name: "Connecter", exact: true }).click()
}

test("demo panel, theme and gestures", async ({ page }) => {
  await page.goto("/")
  await home(page)
  await demo(page)
  await page.getByText("Basses", { exact: true }).click()
  await expect(page.getByText("Basses", { exact: true })).toHaveAttribute("aria-pressed", "true")
  await page.getByRole("button", { name: "Transparence" }).click()
  await expect(page.getByText(/ambiants/)).toBeVisible()
  await page.getByLabel("Thème clair").click()
  await page.getByRole("button", { name: "Commandes", exact: true }).click()
  await page.getByRole("button", { name: "Boîtier" }).click()
  await page.getByLabel("Appui long", { exact: false }).selectOption("11")
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: /Appareil/ }).click()
  await page.getByRole("searchbox").fill("buds pro 2")
  await page.getByRole("button", { name: /B172/ }).click()
  await page.keyboard.press("Escape")
  await expect(page.getByText("Dirac")).toBeVisible()
  await page.reload()
  await expect(page.getByLabel("Thème sombre")).toBeVisible()
  await home(page)
  await demo(page)
  await expect(page.getByText("CMF Buds Pro 2", { exact: true })).toBeVisible()
})

test("manifest, offline reload and shortcut", async ({ page, context }) => {
  await page.goto("/")
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  const manifest = await page.evaluate(async () => await (await fetch("/manifest.webmanifest")).json())
  expect(manifest.display).toBe("standalone")
  expect(manifest.shortcuts.map((entry: { url: string }) => entry.url)).toEqual([
    "/#quick",
    "/#gestures",
    "/#settings",
    "/#model",
  ])
  await context.setOffline(true)
  await page.reload()
  await home(page)
  await expect
    .poll(() =>
      page
        .locator("img")
        .evaluateAll((images) => images.every((i) => (i as HTMLImageElement).naturalWidth > 0)),
    )
    .toBe(true)
  await page.goto("/#gestures")
  await expect(page.getByRole("dialog", { name: "Ajouter un appareil" })).toBeVisible()
})

test("small screens stay inside viewport", async ({ page }) => {
  await page.goto("/")
  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 820 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await home(page)
    await page.getByRole("button", { name: "Ajouter un appareil" }).click()
    await page.getByRole("button", { name: /B172/ }).click()
    await page.keyboard.press("Escape")
    await demo(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await page.getByRole("button", { name: "Quitter la démo" }).click()
  }
})

test("catalogue groups revisions but keeps hardware codes searchable", async ({ page }) => {
  await page.goto("/#model")
  const picker = page.getByRole("dialog")
  const search = picker.getByRole("searchbox")
  await expect(picker.getByRole("button", { name: /CMF Buds Pro 2/ })).toHaveCount(1)
  await expect(picker.getByRole("button", { name: /^CMF Buds 2 B/ })).toHaveCount(1)
  await expect(picker.getByRole("button", { name: /B163/ }).locator("img")).toHaveAttribute(
    "src",
    "/variants/B163-white.webp",
  )
  for (const id of ["B195", "B197"]) {
    await search.fill(id)
    await picker.getByRole("button", { name: new RegExp(id) }).click()
    await expect(picker.getByText(id, { exact: true })).toBeVisible()
    await picker.getByText("Tous les appareils").click()
  }
})

test("model photos fit the picker and gesture chevrons stay centred and inset", async ({ page }) => {
  async function checkMenus() {
    const menus = page.locator("select")
    await expect(menus.first()).toBeVisible()
    for (const menu of await menus.all()) {
      const field = (await menu.boundingBox())!
      const icon = (await menu.locator("+ svg").boundingBox())!
      expect(field.x + field.width - icon.x - icon.width).toBeCloseTo(16)
      expect(field.y + field.height / 2).toBeCloseTo(icon.y + icon.height / 2)
      await expect(menu).toHaveCSS("appearance", "none")
    }
  }
  await page.goto("/")
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    await page.getByRole("button", { name: "Ajouter un appareil" }).click()
    const dialog = page.getByRole("dialog")
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    await expect(dialog.locator("select")).toHaveCount(0)
    await page.getByRole("button", { name: "Casques" }).click()
    await expect(dialog.getByRole("button", { name: /B170/ }).locator("img")).toBeVisible()
    await page.getByRole("searchbox").fill("Ear 3")
    await expect(dialog.getByRole("button", { name: /B173/ })).toBeVisible()
    await page.keyboard.press("Escape")
    if (await dialog.isVisible()) await page.keyboard.press("Escape")
    await demo(page)
    await page.getByText("Commandes", { exact: true }).click()
    await checkMenus()
    await page.keyboard.press("Escape")
    await page.getByLabel("Quitter la démo").click()
  }
})

test("cancelling the browser picker leaves no simulated device", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "serial", {
      value: {
        requestPort: async () => {
          throw new DOMException("cancel", "NotFoundError")
        },
      },
    }),
  )
  await page.goto("/")
  await connect(page)
  await home(page)
  await expect(page.getByRole("alert")).toHaveCount(0)
})

test("a silent serial port times out and never enables controls", async ({ page }) => {
  await page.clock.install()
  await mockSerial(page, false)
  await connect(page)
  await expect(page.getByText("Connexion en cours…")).toBeVisible()
  await page.clock.fastForward(11000)
  await home(page)
  await expect(page.getByRole("alert")).toContainText("sans réponse")
})

test("wait for a valid device response and clear an open panel on Bluetooth loss", async ({ page }) => {
  await mockSerial(page, false)
  await connect(page)
  await expect(page.getByText("Connexion en cours…")).toBeVisible()
  await expect(page.getByRole("button", { name: "Transparence" })).toHaveCount(0)
  await page.evaluate(() => window.dispatchEvent(new Event("battery-test")))
  await expect(page.getByText("79%")).toBeVisible()
  await page.getByLabel("Réglages", { exact: true }).click()
  await page.evaluate(() => window.dispatchEvent(new Event("drop-test")))
  await home(page)
  await expect(page.getByRole("dialog")).toHaveCount(0)
})

test("local timing details report the confirmed sound command and clear on loss", async ({ page }) => {
  await mockSerial(page)
  await connect(page)
  const button = page.getByRole("button", { name: "Transparence" })
  await button.click()
  await expect(button).toHaveAttribute("aria-busy", "false")
  await page.getByLabel("Réglages", { exact: true }).click()
  await page.getByText("Délais Bluetooth").click()
  const details = page.getByRole("dialog").locator("details").filter({ hasText: "Délais Bluetooth" })
  await expect(details).toContainText("Contrôle du bruit")
  await expect(details.locator("dd").last()).toHaveText(/^\d+ ms$/)
  await page.evaluate(() => window.dispatchEvent(new Event("drop-test")))
  await home(page)
  await page.getByLabel("Réglages", { exact: true }).click()
  await expect(page.getByText("Délais Bluetooth")).toHaveCount(0)
})

test("mini-window shares device state with main controls", async ({ page, context }) => {
  await page.goto("/")
  test.skip(
    !(await page.evaluate(() => "documentPictureInPicture" in window)),
    "Document PiP unavailable",
  )
  await home(page)
  await demo(page)
  const opened = context.waitForEvent("page")
  await page.getByLabel("Mini-fenêtre").click()
  const mini = await opened
  await mini.setViewportSize({ width: 370, height: 265 })
  await expect(mini.getByText("Transparence")).toBeVisible()
  await mini.evaluate(() => document.fonts.ready)
  await mini.getByText("Transparence").click()
  await expect(page.getByRole("button", { name: "Transparence" })).toHaveAttribute(
    "aria-pressed",
    "true",
  )
  await page.getByText("Désactivé").click()
  await expect(mini.getByText("Désactivé")).toHaveAttribute("aria-pressed", "true")
  expect(await mini.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(265)
  await mini.close()
  await expect(page.getByLabel("Mini-fenêtre")).toHaveAttribute("aria-pressed", "false")
})

test("watch dashboard reads standard services and disconnects on request", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "bluetooth", {
      value: {
        requestDevice: async () => ({
          name: "CMF Watch Pro 2",
          gatt: {
            connect: async () => ({
              getPrimaryService: async (service: number) => ({
                getCharacteristic: async (id: number) => ({
                  readValue: async () => {
                    if (service === 0x180f && id === 0x2a19)
                      return new DataView(Uint8Array.of(74).buffer)
                    if (service === 0x180a && id === 0x2a26)
                      return new DataView(new TextEncoder().encode("1.2.3").buffer)
                    throw Error()
                  },
                }),
              }),
              disconnect: () => {
                document.body.dataset.disconnected = "yes"
              },
            }),
          },
        }),
      },
    })
  })
  await page.goto("/#model")
  await page.getByText(/Montres CMF/).click()
  await page.getByText("Rechercher à proximité").click()
  await expect(page.getByRole("heading", { name: "CMF Watch Pro 2" })).toBeVisible()
  await expect(page.getByText("74%")).toBeVisible()
  await expect(page.getByText("1.2.3")).toBeVisible()
  await page.getByLabel("Déconnecter la montre").click()
  await expect(page.locator("body")).toHaveAttribute("data-disconnected", "yes")
})

test("Ear (3) case controls use Bluetooth only and start with the actual device state", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "mediaDevices", {
      value: {
        getUserMedia() {
          document.body.dataset.mic = "requested"
          throw Error()
        },
      },
    })
  })
  await mockSerial(page)
  await connect(page)
  await page.getByLabel("Réglages", { exact: true }).click()
  const mic = page.getByRole("switch", { name: "Super Mic du boîtier" })
  const walkie = page.getByRole("switch", { name: "Mode talkie-walkie" })
  await expect(mic).toBeEnabled()
  await expect(mic).toHaveAttribute("aria-checked", "false")
  await expect(walkie).toHaveCount(0)
  await mic.click()
  await expect(walkie).toBeEnabled()
  await walkie.click()
  await expect(walkie).toHaveAttribute("aria-checked", "true")
  await expect(page.locator("body")).not.toHaveAttribute("data-mic", "requested")
  await page.keyboard.press("Escape")
  await page.getByLabel("Déconnecter").click()
  await home(page)
})

test("startup repeats read requests if the device wakes late", async ({ page }) => {
  await page.clock.install()
  await mockSerial(page, false)
  await connect(page)
  await expect(page.getByText("Ear (3) · En attente d’une réponse…")).toBeVisible()
  await expect(page.locator("body")).toHaveAttribute("data-battery-reads", "1")
  await expect(page.locator("body")).toHaveAttribute("data-firmware-reads", "1")
  await page.clock.runFor(2500)
  await expect(page.locator("body")).toHaveAttribute("data-battery-reads", "2")
  await expect(page.locator("body")).toHaveAttribute("data-firmware-reads", "2")
  await page.evaluate(() => window.dispatchEvent(new Event("battery-test")))
  await expect(page.getByText("79%")).toBeVisible()
})

test("all catalogue families and regional hardware codes have a single illustrated entry", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 760 })
  await page.goto("/#model")
  const picker = page.getByRole("dialog")
  const search = picker.getByRole("searchbox")
  for (const [family, id] of [
    ["écouteurs", "B173"],
    ["ecouteur", "B155"],
    ["montre", "D398"],
    ["casque", "B170"],
    ["enceinte", "E494"],
  ]) {
    await search.fill(family)
    const photo = picker.getByRole("button", { name: new RegExp(id) }).locator("img")
    await expect(photo).toBeVisible()
    await photo.evaluate((img: HTMLImageElement) => img.decode())
    expect(await picker.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  }
  for (const id of ["B183", "B187", "B198", "B201"]) {
    await search.fill(id)
    await picker.getByRole("button", { name: new RegExp(id) }).click()
    await expect(picker.getByText(id, { exact: true })).toBeVisible()
    await picker.getByText("Tous les appareils").click()
  }
})
