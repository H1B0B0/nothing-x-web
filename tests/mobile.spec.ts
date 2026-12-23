import { expect, test } from "@playwright/test"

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
