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

test("Headphone Pro keeps both driver curves across local save and QR download", async ({ page }) => {
  const { exportProfile } = await import("../src/device/eqProfile.ts")
  const { encodeQR } = await import("qr")
  const data = await exportProfile(
    "Casque",
    [{ frequency: 110, quality: 1, gain: -3 }],
    "B192",
    [5625, 6875, 8125, 9375].map((frequency) => ({ frequency, gain: 0, quality: 1 })),
  )
  const img = await page.evaluate(
    (grid) => {
      const c = document.createElement("canvas")
      c.width = c.height = grid.length * 6
      const ctx = c.getContext("2d")!
      grid.forEach((row, y) =>
        row.forEach((cell, x) => {
          ctx.fillStyle = cell ? "black" : "white"
          ctx.fillRect(x * 6, y * 6, 6, 6)
        }),
      )
      return c.toDataURL().split(",")[1]
    },
    encodeQR(data, "raw", { border: 4 }),
  )
  await page.goto("/")
  await page.getByText("Essayer la démo").click()
  await page.getByRole("button", { name: /^Appareil ·/ }).click()
  await page.getByRole("searchbox").fill("B192")
  await page.getByRole("button", { name: /B192/ }).click()
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: "Réglages", exact: true }).click()
  await page.getByText("Mes profils et QR codes").click()
  const panel = page.getByRole("dialog")
  await panel
    .getByLabel("Importer une image QR")
    .setInputFiles({ name: "test.png", mimeType: "image/png", buffer: Buffer.from(img, "base64") })
  await expect(panel.getByText(/Aperçu chargé/)).toBeVisible()
  await panel.getByText("Aperçu de précision · Lecture seule").click()
  await expect(panel.getByText("9375")).toBeVisible()
  await panel.getByRole("button", { name: "Enregistrer", exact: true }).click()
  await panel.getByText("Quitter l’aperçu").click()
  await panel.getByRole("button", { name: "Casque", exact: true }).click()
  await panel.getByText("Créer le QR").click()
  await expect(panel.getByLabel("QR du profil")).toBeVisible()
  const download = page.waitForEvent("download")
  await panel.getByText("Télécharger le PNG").click()
  await panel.getByText("Quitter l’aperçu").click()
  await panel.getByLabel("Importer une image QR").setInputFiles({
    name: "again.png",
    mimeType: "image/png",
    buffer: await (await import("node:fs/promises")).readFile(await (await download).path()),
  })
  await panel.getByText("Aperçu de précision · Lecture seule").click()
  await expect(panel.getByText("9375")).toBeVisible()
})
