import { expect, test, type Page } from "@playwright/test"

async function setup(
  page: Page,
  mode: "normal" | "stalled" | "opening" | "multiple" | "new" | "busy" = "normal",
) {
  await page.addInitScript((mode) => {
    const service = "aeac4a03-dff5-498f-843a-34487cf133eb"
    let online = mode !== "new" || localStorage.getItem("grant") === "yes"
    const restore = sessionStorage.getItem("test-restore")
    let calls = 0
    let scans = 0
    const serial = new EventTarget()
    function createPort() {
      return Object.assign(new EventTarget(), {
        getInfo: () => ({ bluetoothServiceClassId: service }),
        connected: online,
        open: async () => {
          document.body.dataset.opens = String(++calls)
          if (restore === "delay" && calls === 1) throw new DOMException("busy", "NetworkError")
          if (restore && calls < 3) throw new DOMException("busy", "InvalidStateError")
          if (mode === "opening") await new Promise(() => {})
          if (mode === "busy" && calls === 1) throw new DOMException("busy", "InvalidStateError")
        },
        close: async () => {},
        readable: new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(Uint8Array.of(85, 64, 1, 7, 64, 3, 0, 1, 1, 2, 68))
          },
        }),
        writable: new WritableStream<Uint8Array>({
          write(bytes) {
            if (bytes[4] >= 0xf0) document.body.dataset.write = "yes"
          },
        }),
      })
    }
    let port = createPort()
    window.addEventListener("out", () => {
      online = false
      port.connected = false
      port.dispatchEvent(new Event("disconnect"))
      serial.dispatchEvent(new Event("disconnect"))
    })
    window.addEventListener("in", () => {
      online = true
      port = createPort()
      serial.dispatchEvent(new Event("connect"))
    })
    Object.assign(serial, {
      getPorts: async () => {
        if (restore === "delay" && ++scans <= 2) return []
        if (restore === "revoked" && calls) return []
        if (restore === "ambiguous" && calls) return [port, createPort()]
        return mode === "multiple" ? [port, createPort()] : [port]
      },
      requestPort: async (options: SerialPortRequestOptions) => {
        if (options.filters?.[0].bluetoothServiceClassId === "df21fe2c-2515-4fdb-8886-f12c4d67927c") {
          return {
            open: async () => {},
            close: async () => {},
            readable: new ReadableStream({
              start(c) {
                c.enqueue(Uint8Array.of(3, 1, 0))
                c.enqueue(Uint8Array.of(3, 0xc1, 0xeb, 0xfd))
              },
            }),
          }
        }
        document.body.dataset.chooser = "yes"
        if (mode === "stalled") await new Promise((resolve) => window.addEventListener("late", resolve))
        online = true
        port.connected = true
        localStorage.setItem("grant", "yes")
        return port
      },
    })
    if (mode !== "new" && mode !== "stalled" && !restore)
      localStorage.setItem("lastConnectedModel", "B173")
    Object.defineProperty(navigator, "serial", { value: serial })
  }, mode)
  await page.goto("/")
}

test("Fast Pair identifies white Ear (3) and reload restores the authorized connection", async ({
  page,
}) => {
  await setup(page, "new")
  await page.getByRole("button", { name: "Ajouter un appareil" }).click()
  await page.getByText("Détecter par Bluetooth").click()
  await expect(page.getByRole("dialog")).toContainText("Blanc")
  await page.getByRole("button", { name: "Connecter", exact: true }).click()
  await expect(page.getByText("68%")).toBeVisible()
  await page.reload()
  await expect(page.getByText("68%")).toBeVisible()
  await expect(page.getByRole("status")).toContainText("Blanc")
  await expect(page.locator("body")).not.toHaveAttribute("data-chooser", "yes")
})

test("reconnect on Bluetooth return, respect disconnect and the opt-out", async ({ page }) => {
  await setup(page)
  const cell = page.getByText("68%")
  await expect(cell).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event("out")))
  await expect(cell).toHaveCount(0)
  await page.evaluate(() => window.dispatchEvent(new Event("in")))
  await expect(cell).toBeVisible()
  await expect(page.locator("body")).toHaveAttribute("data-opens", "2")
  await page.getByLabel("Déconnecter").click()
  await expect(page.getByText("Appareil Bluetooth détecté")).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event("in")))
  await page.getByLabel("Réglages", { exact: true }).click()
  await page.getByRole("switch", { name: "Reconnexion automatique" }).click()
  await page.reload()
  await expect(page.getByText("Appareil Bluetooth détecté")).toBeVisible()
  await expect(page.locator("body")).not.toHaveAttribute("data-opens", "1")
})

test("multiple grants require explicit selection", async ({ page }) => {
  await setup(page, "multiple")
  await expect(page.getByText("Aucun appareil connecté")).toBeVisible()
  await expect(page.locator("body")).not.toHaveAttribute("data-opens", "1")
})

test("a stalled port open exits the loading screen", async ({ page }) => {
  await page.clock.install()
  await setup(page, "opening")
  await expect(page.getByText("Connexion en cours…")).toBeVisible()
  await page.clock.fastForward(11000)
  await expect(page.getByRole("alert")).toContainText("Ouverture du port")
  await expect(page.getByText("Appareil Bluetooth détecté")).toBeVisible()
})

test("a stuck browser chooser expires and its late result is ignored", async ({ page }) => {
  await page.clock.install()
  await setup(page, "stalled")
  await page.getByRole("button", { name: "Confirmer le modèle" }).click()
  await page.getByRole("button", { name: /B173/ }).click()
  await page.getByText("Choisir un autre appareil").click()
  await expect(page.getByText("Choix de l’appareil…")).toBeVisible()
  await page.clock.fastForward(31000)
  await expect(page.getByRole("alert")).toContainText("expirée")
  await page.evaluate(() => window.dispatchEvent(new Event("late")))
  await expect(page.getByText("Appareil Bluetooth détecté")).toBeVisible()
  await expect(page.locator("body")).not.toHaveAttribute("data-opens", "1")
})

test("a busy port can be selected again without an automatic retry loop", async ({ page }) => {
  await setup(page, "busy")
  await expect(page.getByRole("alert")).toContainText("InvalidStateError")
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")))
  await expect(page.locator("body")).toHaveAttribute("data-opens", "1")
  await page.getByText("Resélectionner dans le navigateur").click()
  await expect(page.getByText("68%")).toBeVisible()
  await expect(page.locator("body")).toHaveAttribute("data-chooser", "yes")
})

test("leaving the native chooser does not allow a late port to open", async ({ page }) => {
  await setup(page, "stalled")
  await page.getByRole("button", { name: "Confirmer le modèle" }).click()
  await page.getByRole("button", { name: /B173/ }).click()
  await page.getByText("Choisir un autre appareil").click()
  await page.getByText("Annuler").click()
  await page.evaluate(() => window.dispatchEvent(new Event("late")))
  await expect(page.getByText("Appareil Bluetooth détecté")).toBeVisible()
  await expect(page.locator("body")).not.toHaveAttribute("data-opens", "1")
})

test("choosing an open port again focuses the existing device without duplicating it", async ({
  page,
}) => {
  await setup(page)
  await expect(page.getByText("68%")).toBeVisible()
  await page.getByRole("button", { name: "Appareil · Ear (3)" }).click()
  await page.getByRole("button", { name: /B173/ }).click()
  await page.getByRole("button", { name: "Connecter", exact: true }).click()
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await expect(page.getByText("68%")).toBeVisible()
  await expect(page.locator("body")).toHaveAttribute("data-opens", "1")
  await expect(page.getByRole("navigation", { name: "Mes appareils" }).getByRole("button")).toHaveCount(
    2,
  )
})

test("returning audio stays behind the selected watch, including across reload", async ({ page }) => {
  await page.addInitScript(() => {
    // Reproduce a second port scan between accepting the first packet and rendering
    // the restored device. A normal pageshow can land on either side of that render.
    const save = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      save.call(this, key, value)
      if (key === "lastConnectedModel" && document.body?.dataset.opens) {
        window.dispatchEvent(new Event("pageshow"))
      }
    }
    const watch = Object.assign(new EventTarget(), {
      name: "CMF Watch Pro 2",
      id: "watch",
      gatt: { connect: async () => ({ connected: true, disconnect() {} }) },
    })
    Object.defineProperty(navigator, "bluetooth", {
      value: { requestDevice: async () => watch, getDevices: async () => [watch] },
    })
  })
  await setup(page)
  await expect(page.getByText("68%")).toBeVisible()
  await page.getByRole("button", { name: "Ajouter un appareil" }).click()
  await page.getByText("Montres CMF", { exact: true }).click()
  await page.getByRole("button", { name: /D398/ }).click()
  const bar = page.getByRole("navigation", { name: "Mes appareils" })
  const watch = bar.getByRole("button", { name: "CMF Watch Pro 2" })
  const ears = bar.getByRole("button", { name: "Ear (3)" })
  await expect(watch).toHaveAttribute("aria-pressed", "true")
  await page.evaluate(() => window.dispatchEvent(new Event("out")))
  await expect(ears).toHaveCount(0)
  await page.evaluate(() => window.dispatchEvent(new Event("in")))
  await expect(ears).toHaveAttribute("aria-pressed", "false")
  await expect(watch).toHaveAttribute("aria-pressed", "true")
  await page.reload()
  await expect(watch).toHaveAttribute("aria-pressed", "true")
  await expect(ears).toHaveAttribute("aria-pressed", "false")
  await ears.click()
  await expect(page.getByText("68%")).toBeVisible()
})

test.describe("installed Android PWA audio restore", () => {
  test.use({
    userAgent: "Mozilla/5.0 (Linux; Android 15) Chrome/145.0.0.0 Mobile Safari/537.36",
    viewport: { width: 360, height: 740 },
    isMobile: true,
  })
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const match = window.matchMedia.bind(window)
      window.matchMedia = (query) => match(query.includes("display-mode: standalone") ? "all" : query)
    })
    await setup(page)
    await expect(page.getByText("68%")).toBeVisible()
  })

  test("a reload from the updates panel waits for the grant and the previous port to close", async ({
    page,
  }) => {
    await page.evaluate(() => {
      location.hash = "install"
      sessionStorage.setItem("test-restore", "delay")
    })
    await expect(page.getByText("Application ouverte")).toBeVisible()
    await page.reload()
    await expect(page.getByText("Application ouverte")).toBeVisible()
    await expect(page.locator("body")).toHaveAttribute("data-opens", "3", { timeout: 8000 })
    await expect(page.getByText("Application ouverte")).toBeVisible()
    await page.getByRole("button", { name: "Fermer", exact: true }).click()
    await expect(page.getByText("68%")).toBeVisible()
    await expect(page.locator("body")).not.toHaveAttribute("data-chooser", "yes")
    await expect(page.locator("body")).not.toHaveAttribute("data-write", "yes")
  })

  for (const reason of ["revoked", "ambiguous"]) {
    test("stop retrying a busy port if authorization becomes " + reason, async ({ page }) => {
      await page.evaluate((reason) => sessionStorage.setItem("test-restore", reason), reason)
      await page.reload()
      await expect(page.getByRole("alert")).toBeVisible()
      await expect(page.locator("body")).toHaveAttribute("data-opens", "1")
      await expect(page.locator("body")).not.toHaveAttribute("data-chooser", "yes")
    })
  }

  test("explicit disconnect survives refresh in this window", async ({ page }) => {
    await page.getByLabel("Déconnecter").click()
    await expect(page.getByText("Appareil Bluetooth détecté")).toBeVisible()
    await page.reload()
    await expect(page.getByText("Appareil Bluetooth détecté")).toBeVisible()
    await expect(page.locator("body")).not.toHaveAttribute("data-opens", "1")
  })
})

test("manual connect retries transient RFCOMM open errors automatically", async ({ page }) => {
  await page.addInitScript(() => {
    const service = "aeac4a03-dff5-498f-843a-34487cf133eb"
    let opens = 0
    const port = Object.assign(new EventTarget(), {
      getInfo: () => ({ bluetoothServiceClassId: service }),
      connected: true,
      open: async () => {
        document.body.dataset.opens = String(++opens)
        if (opens === 1) throw new DOMException("rfcomm busy", "NetworkError")
        if (opens === 2) throw new DOMException("stale handle", "InvalidStateError")
      },
      close: async () => {},
      readable: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(Uint8Array.of(85, 64, 1, 7, 64, 3, 0, 1, 1, 6, 68))
        },
      }),
      writable: new WritableStream<Uint8Array>({ write() {} }),
    })
    Object.defineProperty(navigator, "serial", {
      value: Object.assign(new EventTarget(), {
        getPorts: async () => [],
        requestPort: async () => port,
      }),
    })
  })
  await page.goto("/")
  await page.getByRole("button", { name: "Ajouter un appareil" }).click()
  await page.getByRole("searchbox").fill("B192")
  await page.getByRole("button", { name: /B192/ }).click()
  await page.getByRole("button", { name: "Connecter", exact: true }).click()
  await expect(page.getByText("68%")).toBeVisible({ timeout: 8000 })
  await expect(page.locator("body")).toHaveAttribute("data-opens", "3")
})
