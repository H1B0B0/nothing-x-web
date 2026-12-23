import { test, expect, type Page } from "@playwright/test"

test.use({ viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true })

async function picker(
  page: Page,
  mode: "indicate" | "read" | "missing" | "denied" | "silent" | "fallback" | "blocked" | "quietRead",
) {
  await page.addInitScript((mode) => {
    const sensor = Object.assign(new EventTarget(), {
      properties: {
        read: mode === "quietRead" || mode === "read" || mode === "fallback" || mode === "blocked",
        notify: mode === "quietRead" || mode === "fallback" || mode === "blocked",
        indicate: mode === "indicate" || mode === "silent",
      },
      value: new DataView(Uint8Array.of(1, 73, 0).buffer),
      async readValue() {
        document.body.dataset.sensor = "read"
        sensor.dispatchEvent(new Event("characteristicvaluechanged"))
        return sensor.value
      },
      async startNotifications() {
        document.body.dataset.sensor = "started"
        if (mode === "fallback") throw new DOMException("", "NotSupportedError")
        if (mode === "blocked") throw new DOMException("", "NotAllowedError")
        if (mode !== "silent" && mode !== "quietRead")
          sensor.dispatchEvent(new Event("characteristicvaluechanged"))
      },
      async stopNotifications() {
        document.body.dataset.sensor = "stopped"
      },
    })
    window.addEventListener("next-pulse", () => {
      sensor.value = new DataView(Uint8Array.of(0, 84).buffer)
      sensor.dispatchEvent(new Event("characteristicvaluechanged"))
    })
    const gatt = {
      connected: true,
      getPrimaryServices: async () => {
        if (mode !== "missing") throw new DOMException("", "NotSupportedError")
        return [{ uuid: "0000fff0-0000-1000-8000-00805f9b34fb" }]
      },
      disconnect() {},
      connect: async () => gatt,
      async getPrimaryService(id: number) {
        if (id === 0xfff0)
          return {
            getCharacteristic: () => {
              document.body.dataset.private = "touched"
              throw Error()
            },
          }
        if (id !== 0x180d) throw new DOMException("", "NotFoundError")
        document.body.dataset.probed = "yes"
        if (mode === "denied") throw new DOMException("", "SecurityError")
        if (mode === "missing") throw new DOMException("", "NotFoundError")
        return { getCharacteristic: async (id: number) => (id === 0x2a37 ? sensor : undefined) }
      },
    }
    Object.defineProperty(navigator, "bluetooth", {
      value: {
        requestDevice: async () => {
          return { name: "CMF Watch Pro 2", id: "watch", gatt }
        },
      },
    })
  }, mode)
  await page.goto("/#model")
  await page.getByText("Montres CMF", { exact: true }).click()
}

for (const mode of ["indicate", "read", "missing", "denied", "silent", "fallback", "blocked"] as const) {
  test("standard pulse on D398 · " + mode, async ({ page }) => {
    if (mode === "silent") await page.clock.install()
    await picker(page, mode)
    await page.getByRole("button", { name: /D398/ }).click()
    const body = page.locator("body")
    const start = page.getByRole("button", {
      name: mode === "missing" ? "Revérifier le direct" : "Lire le pouls",
      exact: true,
    })
    if (mode === "missing") {
      await expect(page.getByText("Mesure au poignet", { exact: true })).toBeVisible()
      await expect(body).not.toHaveAttribute("data-private", "touched")
    }
    await expect(start).toBeVisible()
    await expect(body).not.toHaveAttribute("data-probed", "yes")
    await start.click()
    const single = mode === "read" || mode === "fallback"
    if (mode === "missing" || mode === "denied" || mode === "blocked") {
      await expect(
        page.getByText(mode === "missing" ? /ne partage pas son pouls/ : /Accès au capteur refusé/),
      ).toBeVisible()
      await expect(body).not.toHaveAttribute("data-sensor", "read")
      await page.getByRole("button", { name: /Santé CMF/ }).click()
      await expect(page.getByRole("button", { name: "Envoyer la demande" })).toBeVisible()
      await expect(body).not.toHaveAttribute("data-private", "touched")
    } else if (mode === "silent") {
      await expect(body).toHaveAttribute("data-sensor", "started")
      await page.clock.fastForward(11000)
      await expect(page.getByText(/Aucune mesure récente/)).toBeVisible()
      await expect(body).toHaveAttribute("data-sensor", "stopped")
    } else {
      await expect(page.getByText("73 bpm")).toBeVisible()
      await expect(
        page.getByText(single ? "Lecture ponctuelle" : "En direct", { exact: true }),
      ).toBeVisible()
      await expect(body).toHaveAttribute("data-sensor", single ? "read" : "started")
      await page.evaluate(() => {
        Object.defineProperty(document, "hidden", { value: true })
        document.dispatchEvent(new Event("visibilitychange"))
      })
      await expect(start).toBeVisible()
      await expect(page.getByText("73 bpm")).toHaveCount(0)
      await expect(body).toHaveAttribute("data-sensor", single ? "read" : "stopped")
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(1)
  })
}

test("direct graph follows only real notifications, including after a silent subscription fallback", async ({
  page,
}) => {
  await page.clock.install()
  await picker(page, "quietRead")
  await page.getByRole("button", { name: /D398/ }).click()
  await page.getByRole("button", { name: "Lire le pouls" }).click()
  await expect(page.locator("body")).toHaveAttribute("data-sensor", "started")
  await page.clock.fastForward(3400)
  await expect(page.getByText("73 bpm")).toBeVisible()
  await expect(page.getByText("Lecture ponctuelle")).toBeVisible()
  const graph = page.getByRole("img", { name: /Fréquence cardiaque, 2 mesures/ })
  await expect(graph).toHaveCount(0)
  await page.evaluate(() => window.dispatchEvent(new Event("next-pulse")))
  await expect(page.getByText("84 bpm")).toBeVisible()
  await expect(page.getByText("En direct", { exact: true })).toBeVisible()
  await page.clock.fastForward(1200)
  await page.evaluate(() => window.dispatchEvent(new Event("next-pulse")))
  await expect(graph).toBeVisible()
  await page.clock.fastForward(11000)
  await expect(graph).toHaveCount(0)
  await expect(page.getByText("84 bpm")).toHaveCount(0)
  await expect(page.locator("body")).toHaveAttribute("data-sensor", "stopped")
})

test("a missing Bluetooth API is explained before pairing", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "bluetooth", { value: undefined }))
  await page.goto("/#model")
  await page.getByText("Montres CMF", { exact: true }).click()
  await expect(page.getByText(/Ce navigateur ne propose pas la connexion Bluetooth/)).toBeVisible()
  await expect(page.getByRole("button", { name: "Rechercher à proximité" })).toBeDisabled()
})
