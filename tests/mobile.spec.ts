import { expect, test } from "@playwright/test"
import { mockSerial } from "./mockSerial"

test("mobile sound and gesture sheets keep changes accessible without stacking panels", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto("/")
  const button = (name: string) => page.getByRole("button", { name, exact: true })
  await button("Essayer la démo").click()
  await expect(button("Transparence")).toBeInViewport()
  await expect(button("Égaliseur")).toBeInViewport()
  await expect(button("Commandes")).toBeInViewport()
  await button("Égaliseur").click()
  const sheet = page.getByRole("dialog", { name: "Égaliseur" })
  await expect(sheet).toBeVisible()
  expect(await sheet.evaluate((el) => el.getBoundingClientRect().bottom)).toBeCloseTo(800, 0)
  await sheet.getByRole("button", { name: "Basses", exact: true }).click()
  const custom = button("Égaliseur personnalisé")
  await custom.click()
  await expect(sheet.getByRole("slider")).toHaveCount(3)
  await expect(custom).toHaveAttribute("aria-pressed", "true")
  await custom.click()
  await expect(sheet.getByRole("slider")).toHaveCount(0)
  await button("Fermer").click()
  await button("Transparence").click()
  await button("Égaliseur").click()
  await expect(sheet.getByRole("button", { name: "Basses", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  )
  await page.keyboard.press("Escape")
  await button("Commandes").click()
  await expect(page.getByRole("dialog")).toHaveCount(1)
  await expect(button("Boîtier")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(button("Transparence")).toHaveAttribute("aria-pressed", "true")
})

for (const initial of [3, 5]) {
  test(
    "Ear (3) custom EQ returns to a preset from settings, initial mode " + initial,
    async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 800 })
      await mockSerial(page, true, initial)
      const button = (name: string) => page.getByRole("button", { name, exact: true })
      await button("Ajouter un appareil").click()
      await page.getByRole("button", { name: /B173/ }).click()
      await button("Connecter").click()
      await button("Réglages").click()
      const custom = button("Égaliseur personnalisé")
      if (initial !== 5) {
        await custom.click()
        await expect(page.locator("body")).toHaveAttribute("data-eq", "5")
        await expect(custom).toHaveAttribute("aria-busy", "false")
        await button("Fermer").click()
        await button("Réglages").click()
      }
      const preset = initial === 3 ? "Basses" : "Équilibré"
      await expect(custom).toContainText(preset)
      await custom.click()
      await expect(page.locator("body")).toHaveAttribute("data-eq", initial === 3 ? "3" : "0")
      await expect(custom).toHaveAttribute("aria-busy", "false")
      await expect(custom).toHaveAttribute("aria-pressed", "false")
      await expect(page.locator("body")).toHaveAttribute("data-battery-reads", "1")
      await button("Fermer").click()
      await button("Égaliseur").click()
      await expect(
        page.getByRole("dialog").getByRole("button", { name: preset, exact: true }),
      ).toHaveAttribute("aria-pressed", "true")
    },
  )
}
