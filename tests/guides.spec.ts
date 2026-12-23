import { test, expect } from "@playwright/test"

test("guide links select only valid profiles and never request permission on load", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "serial", {
      value: {
        requestPort: () => {
          document.body.dataset.prompt = "yes"
        },
      },
    })
    localStorage.setItem("lastConnectedModel", "B173")
  })
  await page.goto("/#model=B155")
  const dialog = page.getByRole("dialog")
  await expect(dialog.getByRole("heading", { name: "Ear (2)" })).toBeVisible()
  await page.goto("/#model=B172")
  await expect(dialog.getByRole("heading", { name: "CMF Buds Pro 2" })).toBeVisible()
  await page.goto("/#model=E494")
  await expect(dialog.getByRole("heading", { name: "CMF Speaker S" })).toBeVisible()
  await expect(page.locator("body")).not.toHaveAttribute("data-prompt", "yes")
  await dialog.getByLabel("Fermer").click()
  await expect(page).toHaveURL("/")
  await page.goto("/#model=B999")
  await expect(dialog).toHaveCount(0)
})

test("Ear (note) setup links to Essential without opening a connection", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "serial", {
      value: {
        requestPort: () => {
          document.body.dataset.prompt = "yes"
        },
      },
    })
  })
  await page.goto("/#model=B191")
  const dialog = page.getByRole("dialog")
  await expect(dialog.getByRole("heading", { name: "Ear (note)" })).toBeVisible()
  await expect(dialog.getByRole("link", { name: "Google Play" })).toHaveAttribute(
    "href",
    "https://play.google.com/store/apps/details?id=com.nothing.napkin",
  )
  await expect(dialog.getByRole("link", { name: "App Store" })).toHaveAttribute(
    "href",
    "https://apps.apple.com/app/id6770790125",
  )
  await expect(dialog.getByText("Tester la lecture Bluetooth")).toBeVisible()
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  await expect(page.locator("body")).not.toHaveAttribute("data-prompt", "yes")
  await page.goto("/#model=B173")
  await expect(dialog.getByRole("button", { name: "Connecter", exact: true })).toBeVisible()
  await expect(dialog.getByRole("link", { name: "Google Play" })).toHaveCount(0)
})
