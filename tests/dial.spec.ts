import { test, expect } from "@playwright/test"
import { readFile } from "node:fs/promises"

test("all three offline watch editors export exact display sizes and only D398 offers BIN", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto("/#model")
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.reload()
  await context.setOffline(true)
  await page.getByText("Montres CMF", { exact: true }).click()
  await page.getByText("Créer un cadran photo").click()
  const select = page.getByLabel("Format de la montre")
  const png = page.getByRole("button", { name: "PNG", exact: true })
  const bin = page.getByRole("button", { name: "BIN", exact: true })
  async function save(button: typeof png) {
    const waiting = page.waitForEvent("download")
    await button.click()
    return readFile(await (await waiting).path())
  }
  for (const [id, w, h] of [
    ["D395", 410, 502],
    ["D398", 466, 466],
    ["D399", 466, 466],
  ] as const) {
    await select.selectOption(id)
    await expect(bin).toHaveCount(id === "D398" ? 1 : 0)
    const file = await save(png)
    expect([file.readUInt32BE(16), file.readUInt32BE(20)]).toEqual([w, h])
    expect(await page.getByRole("dialog").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  }
  await select.selectOption("D398")
  const image = await save(png)
  await page
    .getByLabel("Image du cadran")
    .setInputFiles({ name: "local.png", mimeType: "image/png", buffer: image })
  await page.getByLabel("Zoom").press("ArrowRight")
  await page.getByLabel("Assombrir").press("ArrowRight")
  await page.getByLabel("Simuler l’heure").uncheck()
  const raw = await save(bin)
  expect(raw.readUInt32LE(0)).toEqual(0xa5c48d6c)
  expect(raw.readUInt32LE(20)).toEqual(0x3a474804)
  const offset = 20 + raw.readUInt32LE(16)
  expect(raw.readUInt32LE(offset)).toEqual(0x21c43804)
  expect(offset + 8 + raw.readUInt32LE(offset + 4) + 4).toEqual(raw.length)
  expect(raw.readUInt32LE(raw.length - 4)).toEqual(0xa5c48d6c)
  await page.getByLabel("Réinitialiser le cadran").click()
  await expect(page.getByLabel("Zoom")).toHaveCount(0)
})

for (const [id, code, name, hasBin] of [
  ["D395", "82D5BB7202", "CMF Watch Pro", false],
  ["D398", "34F7285116", "CMF Watch Pro 2", true],
  ["D399", "335BBD62", "CMF Watch 3 Pro", false],
] as const) {
  test(id + " uses its own Bluetooth identity, battery and photo format", async ({ page }) => {
    await page.addInitScript(
      ({ code, name }) => {
        const device = {
          id: "test-watch",
          name,
          gatt: {
            connect: async () => ({
              connected: true,
              disconnect() {},
              getPrimaryService: async (service: number) => {
                if (![0x180f, 0x180a].includes(service)) throw new DOMException("", "NotFoundError")
                return {
                  getCharacteristic: async (id: number) => {
                    if (id === 0x2a19)
                      return {
                        properties: { read: true },
                        readValue: async () => new DataView(Uint8Array.of(83).buffer),
                      }
                    if (id === 0x2a24)
                      return {
                        readValue: async () => new DataView(new TextEncoder().encode(code).buffer),
                      }
                    throw new DOMException("", "NotFoundError")
                  },
                }
              },
            }),
          },
        }
        Object.defineProperty(navigator, "bluetooth", {
          value: { requestDevice: async () => device, getDevices: async () => [] },
        })
      },
      { code, name },
    )
    await page.goto("/#model")
    await page.getByText("Montres CMF", { exact: true }).click()
    await page.getByRole("button", { name: new RegExp(id) }).click()
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible()
    await expect(page.getByText("83%", { exact: true })).toBeVisible()
    await page.getByText("Créer un cadran photo").click()
    await expect(page.getByRole("button", { name: "PNG", exact: true })).toBeVisible()
    await expect(page.getByRole("button", { name: "BIN", exact: true })).toHaveCount(hasBin ? 1 : 0)
    await page.getByRole("button", { name: "Déconnecter la montre" }).click()
    await expect(page.getByText("83%", { exact: true })).toHaveCount(0)
  })
}
