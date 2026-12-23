import { test, expect } from "@playwright/test"

test("EQ library round-trips a QR image offline without applying an imported profile", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto("/")
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.reload()
  await context.setOffline(true)
  await page.getByRole("button", { name: "Essayer la démo" }).click()
  await page.getByRole("button", { name: "Réglages", exact: true }).click()
  const panel = page.getByRole("dialog")
  await panel.getByRole("switch", { name: "Égaliseur avancé" }).click()
  await panel.getByText("Mes profils et QR codes").click()
  await panel.getByRole("slider").first().press("ArrowRight")
  await panel.getByLabel("Nom du profil").fill("Écoute")
  await panel.getByRole("button", { name: "Enregistrer", exact: true }).click()
  await expect(panel.getByRole("button", { name: "Écoute", exact: true })).toBeVisible()
  await panel.getByRole("button", { name: "Créer le QR" }).click()
  const canvas = panel.getByLabel("QR du profil")
  await expect(canvas).toBeVisible()
  const download = page.waitForEvent("download")
  await panel.getByRole("button", { name: "Télécharger le PNG" }).click()
  const file = await download
  expect(file.suggestedFilename()).toEqual("nothing-x-eq.png")
  await panel.getByRole("button", { name: "À plat", exact: true }).click()
  await expect(canvas).toBeHidden()
  await expect(panel.getByRole("button", { name: "Appliquer", exact: true })).toBeDisabled()
  const imported = panel.locator("input[type=file]")
  await imported.setInputFiles({
    name: file.suggestedFilename(),
    mimeType: "image/png",
    buffer: await (await import("node:fs/promises")).readFile(await file.path()),
  })
  await expect(panel.getByText(/Aperçu chargé/)).toBeVisible()
  await expect(panel.getByRole("slider").first()).toHaveValue("0.1")
  await expect(panel.getByRole("button", { name: "Appliquer", exact: true })).toBeEnabled()
  expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  await imported.setInputFiles({ name: "bad.png", mimeType: "image/png", buffer: Buffer.from("bad") })
  await expect(panel.getByText(/QR EQ illisible/)).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem("eq:B173"))).toBeTruthy()
})
