import { expect, test, type Page } from "@playwright/test"

test.use({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true })

async function chooseWatch(page: Page, model: string, known = false) {
  await page.addInitScript(
    ({ model, known }) => {
      const requests: RequestDeviceOptions[] = []
      const battery = Object.assign(new EventTarget(), {
        properties: { read: true, notify: true },
        async startNotifications() {
          document.body.dataset.subscribed = "yes"
        },
        async readValue() {
          document.body.dataset.battery = "yes"
          return new DataView(Uint8Array.of(74).buffer)
        },
      })
      const watch = {
        id: "local-watch",
        name: known ? "CMF Watch Pro 2" : "Poignet gauche",
        gatt: {
          connect: async () => ({
            disconnect() {
              document.body.dataset.disconnected = "yes"
            },
            getPrimaryService: async (service: number) => ({
              getCharacteristic: async (id: number) => {
                if (service === 0x180f && id === 0x2a19) return battery
                if (service === 0x180a && id === 0x2a24)
                  return { readValue: async () => new DataView(new TextEncoder().encode(model).buffer) }
                throw Error()
              },
            }),
          }),
        },
      }
      Object.defineProperty(navigator, "bluetooth", {
        value: {
          getDevices: async () => (known ? [watch] : []),
          async requestDevice(options: RequestDeviceOptions) {
            requests.push(options)
            sessionStorage.requests = JSON.stringify(requests)
            if (requests.length === 1) throw new DOMException("Cancelled", "NotFoundError")
            return watch
          },
        },
      })
    },
    { model, known },
  )
  await page.goto("/#model")
  await page.getByText("Montres CMF", { exact: true }).click()
  if (known) await expect(page.getByText("Déjà autorisée", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: /D398/ }).click()
}

const allDevices = (page: Page) =>
  page.getByRole("button", { name: "Afficher tous les appareils Bluetooth" })

test("a renamed watch can be identified after a manual wider scan", async ({ page }) => {
  await chooseWatch(page, "34F7285116")
  await expect(allDevices(page)).toBeVisible()
  const requests = () => page.evaluate(() => JSON.parse(sessionStorage.requests))
  const first = await requests()
  expect(first).toHaveLength(1)
  expect(first[0].filters).toEqual(
    expect.arrayContaining([{ namePrefix: expect.stringMatching(/cmf/i) }, { services: [0xfff0] }]),
  )
  expect(first[0].acceptAllDevices).toBeFalsy()
  await allDevices(page).click()
  await expect(page.getByRole("heading", { name: "CMF Watch Pro 2" })).toBeVisible()
  await expect(page.getByText("74%")).toBeVisible()
  await expect(page.locator("main img[src='/variants/D398-blue.webp']").first()).toBeVisible()
  const second = await requests()
  expect(second).toHaveLength(2)
  expect(second[1].acceptAllDevices).toBe(true)
  expect(second[1].filters).toBeUndefined()
  expect(second[1].optionalServices).toEqual(expect.arrayContaining([0x180a, 0x180f, 0xfff0]))
})

for (const model of ["unknown", "82D5BB7201"]) {
  test(
    "wider scan for D398 rejects " + model + " before reading battery or subscribing",
    async ({ page }) => {
      await chooseWatch(page, model)
      await allDevices(page).click()
      const body = page.locator("body")
      await expect(body).toHaveAttribute("data-disconnected", "yes")
      await expect(page.getByRole("dialog")).toBeVisible()
      await expect(page.getByRole("button", { name: "Déconnecter la montre" })).toHaveCount(0)
      expect(await body.getAttribute("data-battery")).toBeNull()
      expect(await body.getAttribute("data-subscribed")).toBeNull()
    },
  )
}

test("the D398 tile reuses its single authorized watch without another picker", async ({ page }) => {
  await chooseWatch(page, "34F7285116", true)
  await expect(page.getByText("74%")).toBeVisible()
  expect(await page.evaluate(() => sessionStorage.getItem("requests"))).toBeNull()
})

const search = (page: Page) => page.getByRole("button", { name: "Rechercher à proximité" })

test("new watches use a filtered Chrome chooser and only time out after selection", async ({ page }) => {
  await page.clock.install()
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "bluetooth", {
      value: {
        async requestDevice(options: RequestDeviceOptions) {
          sessionStorage.request = JSON.stringify(options)
          await new Promise((resolve) =>
            window.addEventListener("select-watch", resolve, { once: true }),
          )
          return {
            id: "local-watch",
            name: "CMF Watch Pro 2-ABCD",
            gatt: { connect: () => new Promise(() => {}) },
          }
        },
      },
    })
  })
  await page.goto("/#model")
  await page.getByText("Montres CMF", { exact: true }).click()
  await expect(page.getByText("Identifier par QR code")).toHaveCount(0)
  expect(await page.evaluate(() => sessionStorage.getItem("request"))).toBeNull()
  await search(page).click()
  const request = await page.evaluate(() => JSON.parse(sessionStorage.request))
  expect(request.acceptAllDevices).toBeFalsy()
  expect(request.filters).toEqual(
    expect.arrayContaining([
      { services: [0xfff0] },
      { services: [0xefe7] },
      { manufacturerData: [{ companyIdentifier: 0x0ccb }] },
    ]),
  )
  expect(request.optionalServices).toContain("77d4e67c-2fe2-2334-0d35-9ccd078f529c")
  await page.clock.fastForward(30_000)
  await expect(page.getByRole("button", { name: "Recherche…" })).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event("select-watch")))
  await expect(page.getByRole("button", { name: "Connexion…", exact: true })).toBeVisible()
  await page.clock.fastForward(26_000)
  await expect(page.getByText(/Délai dépassé/)).toBeVisible()
  await expect(search(page)).toBeEnabled()
})

test("older browsers fall back to name and service filters without widening a cancelled chooser", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const requests: RequestDeviceOptions[] = []
    Object.defineProperty(navigator, "bluetooth", {
      value: {
        async requestDevice(options: RequestDeviceOptions) {
          requests.push(options)
          sessionStorage.requests = JSON.stringify(requests)
          if ("filters" in options && options.filters.some((filter) => filter.manufacturerData))
            throw new TypeError("Unsupported filter")
          throw new DOMException("Cancelled", "NotFoundError")
        },
      },
    })
  })
  await page.goto("/#model")
  await page.getByText("Montres CMF", { exact: true }).click()
  await search(page).click()
  await expect(allDevices(page)).toBeVisible()
  const requests = await page.evaluate(() => JSON.parse(sessionStorage.requests))
  expect(requests).toHaveLength(2)
  expect(requests[1].filters).toContainEqual({ namePrefix: "CMF Watch" })
  expect(requests[1].filters).toContainEqual({ services: [0xfff0] })
  expect(requests[1].acceptAllDevices).toBeFalsy()
})

for (const end of ["timeout", "close"] as const) {
  test("only a real advertisement marks a granted watch nearby until " + end, async ({ page }) => {
    await page.clock.install()
    await page.addInitScript(() => {
      const watch = Object.assign(new EventTarget(), {
        id: "watch",
        name: "CMF Watch Pro 2-ABCD",
        async watchAdvertisements({ signal }: { signal: AbortSignal }) {
          const data = document.body.dataset
          data.listeners = String(Number(data.listeners || 0) + 1)
          signal.addEventListener("abort", () => (data.stopped = "yes"))
        },
      })
      const unknown = {
        id: "headphones",
        name: "Ear (3)",
        async watchAdvertisements() {
          document.body.dataset.unknown = "yes"
        },
      }
      window.addEventListener("broadcast", () => watch.dispatchEvent(new Event("advertisementreceived")))
      Object.defineProperty(navigator, "bluetooth", {
        value: {
          getDevices: async () => [watch, watch, unknown],
          requestDevice() {
            document.body.dataset.picker = "yes"
          },
        },
      })
    })
    await page.goto("/#model")
    await page.getByText("Montres CMF", { exact: true }).click()
    const body = page.locator("body")
    const granted = page.getByRole("button", { name: /CMF Watch Pro 2-ABCD/ })
    await expect(granted).toContainText("Déjà autorisée")
    await expect(granted.locator("img")).toHaveAttribute("src", "/variants/D398-orange.webp")
    await expect(body).toHaveAttribute("data-listeners", "1")
    await expect(body).not.toHaveAttribute("data-unknown")
    await page.evaluate(() => window.dispatchEvent(new Event("broadcast")))
    await expect(granted).toContainText("À proximité")
    if (end === "close") {
      await page.getByRole("dialog").getByRole("button", { name: "Fermer", exact: true }).click()
    } else {
      await page.clock.fastForward(16_000)
      await page.evaluate(() => window.dispatchEvent(new Event("broadcast")))
      await expect(granted).toContainText("Déjà autorisée")
    }
    await expect(body).toHaveAttribute("data-stopped", "yes")
    await expect(body).not.toHaveAttribute("data-picker")
  })
}
