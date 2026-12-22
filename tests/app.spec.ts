import { expect, test } from "@playwright/test"
import { encode } from "../src/device/protocol.ts"

test("demo panel, theme and gestures", async ({ page }) => {
  await page.goto("/")
  await page.getByText("Basses", { exact: true }).click()
  await expect(page.getByText("Basses", { exact: true })).toHaveAttribute("aria-pressed", "true")
  await page.getByText("Transparence").click()
  await expect(page.getByText(/ambiants/)).toBeVisible()
  await page.getByLabel("Thème clair").click()
  await page.getByText("Commandes").click()
  await page.getByRole("button", { name: "Boîtier" }).click()
  await page.getByLabel("Appui long", { exact: false }).selectOption("11")
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: /Appareil/ }).click()
  await page.getByText("Noir", { exact: true }).click()
  await page.getByLabel("Modèle").selectOption("B172")
  await page.keyboard.press("Escape")
  await expect(page.getByText("Dirac")).toBeVisible()
  await page.reload()
  await expect(page.getByLabel("Thème sombre")).toBeVisible()
  await expect(page.getByText("CMF Buds Pro 2")).toBeVisible()
})

test("push-to-talk releases on keyboard, pointer cancellation and blur", async ({ page }) => {
  await page.goto("/")
  const mic = page.getByLabel("Maintenir pour parler")
  await expect(mic).toBeVisible()
  await page.keyboard.down("Space")
  await expect(mic).toHaveAttribute("aria-pressed", "true")
  await page.keyboard.up("Space")
  await expect(mic).toHaveAttribute("aria-pressed", "false")
  await mic.hover()
  await page.mouse.down()
  await expect(mic).toHaveAttribute("aria-pressed", "true")
  await page.mouse.move(0, 0)
  await page.mouse.up()
  await expect(mic).toHaveAttribute("aria-pressed", "false")
  await mic.focus()
  await page.keyboard.down("Enter")
  await page.evaluate(() => window.dispatchEvent(new Event("blur")))
  await expect(mic).toHaveAttribute("aria-pressed", "false")
})

test("manifest, offline reload and shortcut", async ({ page, context }) => {
  await page.goto("/")
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  const manifest = await page.evaluate(async () => await (await fetch("/manifest.webmanifest")).json())
  expect(manifest.display).toBe("standalone")
  expect(manifest.shortcuts[0].url).toBe("/#talk")
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByText("Mode démo")).toBeVisible()
  await page.goto("/#talk")
  await expect(page.getByRole("dialog")).toBeVisible()
  expect(await page.locator("img").evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0)
})

test("small screens stay inside viewport", async ({ page }) => {
  await page.goto("/")
  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 820 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await page.getByRole("button", { name: /Appareil/ }).click()
    await page.getByLabel("Modèle").selectOption("B195")
    await page.keyboard.press("Escape")
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
})

test("mock Web Serial reads, writes, learns an unknown push and disconnects", async ({ page }) => {
  const samples = [
    encode(1, [0x4007, [3, 2, 79, 3, 83, 4, 45]]),
    encode(2, [0x401e, [1, 1, 0]]),
    encode(3, [0x401e, [1, 7, 0]]),
    encode(4, [0x60ab, [1]]),
    encode(5, [0x60ab, [0]]),
  ].map((x) => [...x])
  await page.addInitScript((frames) => {
    let controller: ReadableStreamDefaultController
    let anc = 1
    const send = (n: number) => controller.enqueue(Uint8Array.from(frames[n]))
    const serial = {
      requestPort: async (options: SerialPortRequestOptions) => {
        if (!options.filters?.length) throw Error()
        return {
          open: async () => {},
          close: async () => {},
          readable: new ReadableStream({
            start(c) {
              controller = c
            },
          }),
          writable: new WritableStream({
            write(bytes: Uint8Array) {
              const cmd = bytes[3] + bytes[4] * 256
              if (cmd === 0xc007) send(0)
              if (cmd === 0xc01e) send(anc)
              if (cmd === 0xf00f && bytes[9] === 7) anc = 2
            },
          }),
        }
      },
    }
    Object.defineProperty(navigator, "serial", { value: serial })
    window.addEventListener("press-test", () => send(3))
    window.addEventListener("release-test", () => send(4))
  }, samples)
  await page.goto("/")
  await page.getByText("Connecter", { exact: true }).click()
  await expect(page.getByText("79%")).toBeVisible()
  await page.getByText("Transparence").click()
  await expect(page.getByText(/ambiants/)).toBeVisible()
  await page.getByLabel("Configurer le push-to-talk").click()
  await page.getByText("Détecter les appuis").click()
  for (const type of ["press", "release", "press", "release"])
    await page.evaluate((type) => window.dispatchEvent(new Event(type + "-test")), type)
  await page.getByText("Utiliser ce signal pour TALK").click()
  await page.keyboard.press("Escape")
  await page.evaluate(() => window.dispatchEvent(new Event("press-test")))
  await expect(page.getByText(/Boîtier actif/)).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event("release-test")))
  await expect(page.getByLabel("Maintenir pour parler")).toHaveAttribute("aria-pressed", "false")
  await page.getByText("Déconnecter").click()
  await expect(page.getByText("Mode démo")).toBeVisible()
})
