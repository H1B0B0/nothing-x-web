import { expect, test, type Page } from "@playwright/test"
import { encodeQR } from "qr"

test.use({ viewport: { width: 360, height: 760 }, isMobile: true, hasTouch: true })

const pairing = "https://example.invalid/watch?M=020000000001&P=34F72851&C=19"
type Mode = "valid" | "unrelated" | "denied" | "blank" | "pending"

async function openScanner(page: Page, mode: Mode) {
  const links: string[] = []
  page.on("request", (request) => {
    if (request.url().includes("example.invalid")) links.push(request.url())
  })
  await page.addInitScript(
    ({ mode, grid }) => {
      Object.defineProperty(navigator, "bluetooth", {
        value: {
          requestDevice: async () => {
            document.body.dataset.picker = "yes"
          },
        },
      })

      // Only replace the camera source. Exercise the real video element and QR decoder.
      const photo = document.createElement("canvas")
      photo.width = photo.height = 640
      const ctx = photo.getContext("2d")!
      ctx.fillStyle = "white"
      ctx.fillRect(0, 0, 640, 640)
      const size = Math.floor(480 / grid.length)
      const pad = Math.floor((640 - grid.length * size) / 2)
      ctx.fillStyle = "black"
      if (mode !== "blank")
        grid.forEach((row, y) =>
          row.forEach((cell, x) => {
            if (cell) ctx.fillRect(pad + x * size, pad + y * size, size, size)
          }),
        )
      Object.assign(window, { photo })
      Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
        value: async (constraints: MediaStreamConstraints) => {
          const data = document.body.dataset
          data.camera = String(Number(data.camera ?? 0) + 1)
          data.audio = String(constraints.audio)
          if (mode === "denied") throw new DOMException("Permission denied", "NotAllowedError")
          if (mode === "pending")
            await new Promise((resolve) => window.addEventListener("grant", resolve, { once: true }))
          const canvas = document.createElement("canvas")
          canvas.width = 960
          canvas.height = photo.height
          const frame = canvas.getContext("2d")!
          const stream = canvas.captureStream(10)
          const [track] = stream.getVideoTracks()
          const timer = setInterval(() => {
            data.track = track.readyState
            if (track.readyState === "ended") return clearInterval(timer)
            frame.drawImage(photo, 160, 0)
          }, 100)
          return stream
        },
      })
    },
    {
      mode,
      grid: encodeQR(mode === "unrelated" ? "https://example.invalid/other" : pairing, "raw", {
        border: 4,
      }),
    },
  )
  const response = await page.goto("/#model")
  expect(response?.headers()["permissions-policy"]).toContain("camera=(self)")
  if (mode === "valid") {
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
    await page.reload()
    await page.context().setOffline(true)
  }
  await page.getByText("Montres CMF", { exact: true }).click()
  await page.getByText("Identifier par QR code").click()
  const body = page.locator("body")
  const start = page.getByRole("button", { name: "Scanner avec la caméra" })
  await expect(start).toBeVisible()
  await expect(body).not.toHaveAttribute("data-camera")
  await start.click()
  await expect(body).toHaveAttribute("data-camera", "1")
  await expect(body).toHaveAttribute("data-audio", "false")
  return { body, links }
}

for (const mode of ["valid", "unrelated"] as const) {
  test("local camera scan stops without opening a link or Bluetooth · " + mode, async ({ page }) => {
    const { body, links } = await openScanner(page, mode)
    await expect(page.getByText(mode === "valid" ? /D398 · Orange/ : /Code non reconnu/)).toBeVisible({
      timeout: 10000,
    })
    await expect(body).toHaveAttribute("data-track", "ended")
    await expect(body).not.toHaveAttribute("data-picker")
    await expect(body).not.toContainText(/020000000001|example.invalid/)
    await expect(page.getByRole("button", { name: "Sélectionner en Bluetooth" })).toHaveCount(
      mode === "valid" ? 1 : 0,
    )
    expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toMatch(
      /020000000001|example.invalid/,
    )
    expect(links).toEqual([])
    if (mode === "valid") {
      await expect(page.getByRole("button", { name: "Sélectionner en Bluetooth" })).toBeInViewport({
        ratio: 1,
      })
      await page.getByRole("button", { name: "Lire un autre code" }).click()
      await expect(page.getByText(/D398 · Orange/)).toHaveCount(0)
      await expect(body).toHaveAttribute("data-camera", "1")
    }
  })
}

test("camera denial leaves local image decoding available", async ({ page }) => {
  const { body } = await openScanner(page, "denied")
  await expect(page.getByText(/Accès à la caméra refusé/)).toBeVisible()
  const image = await page.evaluate(
    () => (window as unknown as { photo: HTMLCanvasElement }).photo.toDataURL().split(",")[1],
  )
  await page.getByLabel("Photo du QR de la montre").setInputFiles({
    name: "watch.png",
    mimeType: "image/png",
    buffer: Buffer.from(image, "base64"),
  })
  await expect(page.getByText(/D398 · Orange/)).toBeVisible()
  await expect(body).toHaveAttribute("data-camera", "1")
})

test("manual cancellation releases the active camera", async ({ page }) => {
  const { body } = await openScanner(page, "blank")
  await expect(body).toHaveAttribute("data-track", "live")
  const stop = page.getByRole("button", { name: "Arrêter le scan" })
  await expect(stop).toBeInViewport({ ratio: 1 })
  await stop.click()
  await expect(body).toHaveAttribute("data-track", "ended")
})

for (const action of ["close", "hide"] as const) {
  test(
    "late permission after " + action + " releases the camera without using its frame",
    async ({ page }) => {
      const { body } = await openScanner(page, "pending")
      if (action === "close") await page.getByText("Identifier par QR code").click()
      else
        await page.evaluate(() => {
          Object.defineProperty(document, "hidden", { value: true })
          Object.defineProperty(document, "visibilityState", { value: "hidden" })
          document.dispatchEvent(new Event("visibilitychange"))
        })
      await expect(page.getByRole("button", { name: "Arrêter le scan" })).toHaveCount(0)
      await page.evaluate(() => window.dispatchEvent(new Event("grant")))
      await expect(body).toHaveAttribute("data-track", "ended")
      await expect(page.getByText(/D398 · Orange/)).toHaveCount(0)
    },
  )
}

test("an idle scanner times out and releases the active camera", async ({ page }) => {
  await page.clock.install()
  const { body } = await openScanner(page, "blank")
  await expect(body).toHaveAttribute("data-track", "live")
  await page.clock.fastForward(61_000)
  await expect(page.getByText(/Scan terminé après une minute/)).toBeVisible()
  await expect(body).toHaveAttribute("data-track", "ended")
  await expect(page.getByRole("button", { name: "Choisir une photo" })).toBeVisible()
})

test("leaving the watch picker stops live video", async ({ page }) => {
  const { body } = await openScanner(page, "blank")
  await expect(body).toHaveAttribute("data-track", "live")
  await page.getByRole("dialog").getByRole("button", { name: "Fermer", exact: true }).click()
  await expect(body).toHaveAttribute("data-track", "ended")
  await expect(body).not.toHaveAttribute("data-picker")
})
