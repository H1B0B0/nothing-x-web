import { expect, test } from "@playwright/test"
import { mockSerial } from "./mockSerial"

test("Ear (3) reads back the boost level, remembers it on toggle and fits narrow screens", async ({
  page,
}) => {
  await mockSerial(page)
  await page.goto("/#model=B173")
  await page.getByRole("button", { name: "Connecter", exact: true }).click()
  const toggle = page.getByRole("switch", { name: "Boost Bass" })
  const strength = page.getByRole("group", { name: "Intensité du Boost Bass" })
  await expect(toggle).toHaveAttribute("aria-checked", "false")
  await expect(strength.getByRole("button")).toHaveCount(5)
  const level = strength.getByRole("button", { name: "Boost Bass niveau 4" })
  await level.click()
  await expect(level).toHaveAttribute("aria-pressed", "true")
  await expect(page.locator("body")).toHaveAttribute("data-bass", "1,8")
  await expect(toggle).toHaveAttribute("aria-busy", "false")
  await toggle.click()
  await expect(page.locator("body")).toHaveAttribute("data-bass", "0,8")
  await expect(toggle).toHaveAttribute("aria-busy", "false")
  await toggle.click()
  await expect(page.locator("body")).toHaveAttribute("data-bass", "1,8")
  await page.setViewportSize({ width: 320, height: 780 })
  await expect(level).toHaveAttribute("aria-pressed", "true")
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})

test("demo EQ remains independent and the available boost levels follow the hardware revision", async ({
  page,
}) => {
  await page.goto("/")
  await page.getByText("Essayer la démo").click()
  const voices = page.getByRole("button", { name: "Voix", exact: true })
  await voices.click()
  await page.getByRole("button", { name: "Boost Bass niveau 5" }).click()
  await expect(voices).toHaveAttribute("aria-pressed", "true")
  for (const [id, count] of [
    ["B195", 2],
    ["B172", 5],
    ["B155", 0],
  ] as const) {
    await page.getByRole("button", { name: /^Appareil ·/ }).click()
    await page.getByRole("searchbox").fill(id)
    await page.getByRole("button", { name: new RegExp(id) }).click()
    await page.keyboard.press("Escape")
    await expect(page.getByRole("button", { name: /Boost Bass niveau/ })).toHaveCount(count)
  }
})
