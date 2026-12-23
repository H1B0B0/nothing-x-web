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
