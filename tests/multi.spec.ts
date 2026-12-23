import { expect, test, type Page } from "@playwright/test"
import { mockSerial } from "./mockSerial"

async function add(page: Page, code: string) {
  await page.getByRole("button", { name: "Ajouter un appareil" }).click()
  await page.getByRole("button", { name: new RegExp(code) }).click()
  await page.getByRole("button", { name: "Connecter", exact: true }).click()
  await expect(page.getByRole("dialog")).toHaveCount(0)
}

test("two audio sessions and a watch keep separate state while switching and disconnecting", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const source = Object.assign(new EventTarget(), {
      name: "CMF Watch Pro 2",
      id: "watch-01",
      gatt: {
        connect: async () => ({
          connected: true,
          getPrimaryService: async () => ({
            getCharacteristic: async (id: number) => ({
              readValue: async () =>
                new DataView(
                  id === 0x2a19 ? Uint8Array.of(74).buffer : new TextEncoder().encode("1.2.3").buffer,
                ),
            }),
          }),
          disconnect: () => {},
        }),
      },
    })
    Object.defineProperty(navigator, "bluetooth", { value: { requestDevice: async () => source } })
  })
  await mockSerial(page)
  const bar = page.getByRole("navigation", { name: "Mes appareils" })
  const ear3 = bar.getByRole("button", { name: "Ear (3)" })
  const ear2 = bar.getByRole("button", { name: "Ear (2)" })
  const transparency = page.getByRole("button", { name: "Transparence" })
  await add(page, "B173")
  await expect(ear3).toHaveAttribute("aria-pressed", "true")
  await transparency.click()
  await expect(transparency).toHaveAttribute("aria-busy", "false")
  await add(page, "B155")
  await expect(ear2).toHaveAttribute("aria-pressed", "true")
  await expect(transparency).toHaveAttribute("aria-pressed", "false")
  await page.getByRole("button", { name: "Ajouter un appareil" }).click()
  await page.getByRole("button", { name: "Montres CMF" }).click()
  await page.getByText("Rechercher à proximité").click()
  await expect(page.getByText("74%")).toBeVisible()
  await expect(bar.getByRole("button")).toHaveCount(4)
  await expect(transparency).toHaveCount(0)
  await page.setViewportSize({ width: 320, height: 780 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await ear3.click()
  await expect(transparency).toHaveAttribute("aria-pressed", "true")
  await page.getByLabel("Déconnecter", { exact: true }).click()
  await expect(ear3).toHaveCount(0)
  await expect(ear2).toHaveAttribute("aria-pressed", "true")
  await expect(transparency).toHaveAttribute("aria-pressed", "false")
  await bar.getByRole("button", { name: "CMF Watch Pro 2" }).click()
  await page.getByLabel("Déconnecter la montre").click()
  await expect(ear2).toHaveAttribute("aria-pressed", "true")
  await expect(bar.getByRole("button")).toHaveCount(2)
})
