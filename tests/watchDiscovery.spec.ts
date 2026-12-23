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
