import { test, expect, type Page } from "@playwright/test"

test("EQ library round-trips a QR image offline without applying an imported profile", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto("/")
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.reload()
  await context.setOffline(true)
  await page.evaluate(() => {
    Object.defineProperty(navigator, "canShare", { value: () => false })
    Object.defineProperty(navigator, "share", {
      value: () => {
        throw Error("not supported")
      },
    })
  })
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
  await expect(panel.getByText("Partager le QR")).toHaveCount(0)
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

test("Headphone Pro keeps both driver curves across rename, native share and QR download", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 760 })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "canShare", {
      value: ({ files }: ShareData) => files?.length === 1 && files[0].type === "image/png",
    })
    Object.defineProperty(navigator, "share", {
      value: async (data: ShareData) => {
        if (!navigator.userActivation.isActive || Object.keys(data).join() !== "files") throw Error()
        const file = data.files![0]
        if (file.name !== "nothing-x-eq.png") throw Error()
        const reader = new FileReader()
        reader.onload = () => {
          document.body.dataset.shared = String(reader.result)
        }
        reader.readAsDataURL(file)
      },
    })
  })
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
  await panel.getByLabel("Renommer Casque").click()
  await panel.getByLabel("Nouveau nom").fill("Studio")
  await panel.getByLabel("Valider le nom").click()
  await expect(panel.getByLabel("Nom du profil")).toHaveValue("Studio")
  await panel.getByRole("button", { name: "Studio", exact: true }).click()
  await panel.getByText("Créer le QR").click()
  await expect(panel.getByLabel("QR du profil")).toBeVisible()
  expect(await page.evaluate(() => document.body.dataset.shared)).toBeUndefined()
  await panel.getByText("Partager le QR").click()
  await expect(page.locator("body")).toHaveAttribute("data-shared", /^data:image\/png;base64,/)
  const download = page.waitForEvent("download")
  await panel.getByText("Télécharger le PNG").click()
  await panel.getByText("Quitter l’aperçu").click()
  const buffer = await (await import("node:fs/promises")).readFile(await (await download).path())
  expect(await page.evaluate(() => document.body.dataset.shared)).toBe(
    "data:image/png;base64," + buffer.toString("base64"),
  )
  await panel.getByLabel("Importer une image QR").setInputFiles({
    name: "again.png",
    mimeType: "image/png",
    buffer,
  })
  await expect(panel.getByText(/Aperçu chargé/)).toBeVisible()
  await expect(panel.getByLabel("Nom du profil")).toHaveValue("Studio")
  await panel.getByText("Aperçu principal · Lecture seule").click()
  await expect(panel.getByRole("cell", { name: "-3.0", exact: true })).toBeVisible()
  await panel.getByText("Aperçu de précision · Lecture seule").click()
  await expect(panel.getByText("9375")).toBeVisible()
})

async function openLibrary(page: Page) {
  await page.setViewportSize({ width: 320, height: 760 })
  await page.goto("/")
  await page.getByRole("button", { name: "Essayer la démo" }).click()
  await page.getByRole("button", { name: "Réglages", exact: true }).click()
  const panel = page.getByRole("dialog")
  await panel.getByRole("switch", { name: "Égaliseur avancé" }).click()
  await panel.getByText("Mes profils et QR codes").click()
  return panel
}

test("EQ renaming rejects invalid names and a stale tab never overwrites newer profiles", async ({
  page,
  context,
}) => {
  const panel = await openLibrary(page)
  for (const name of ["Écoute", "Voix"]) {
    await panel.getByLabel("Nom du profil").fill(name)
    await panel.getByRole("button", { name: "Enregistrer", exact: true }).click()
    await expect(panel.getByLabel("Renommer " + name)).toBeVisible()
  }
  await panel.getByLabel("Renommer Voix").click()
  const input = panel.getByLabel("Nouveau nom")
  for (const value of ["   ", " Écoute ", "a".repeat(17)]) {
    await input.fill(value)
    await expect(panel.getByLabel("Valider le nom")).toBeDisabled()
    await input.press("Enter")
    await expect(input).toBeVisible()
  }
  await input.press("Escape")
  await panel.getByLabel("Renommer Voix").click()
  await input.fill("Concert")
  expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  const other = await openLibrary(await context.newPage())
  await other.getByLabel("Renommer Voix").click()
  await other.getByLabel("Nouveau nom").fill("Cinéma")
  await other.getByLabel("Nouveau nom").press("Enter")
  await expect(other.getByText("Profil renommé.")).toBeVisible()
  const latest = await page.evaluate(() => localStorage.getItem("eq:B173"))
  await panel.getByLabel("Valider le nom").click()
  await expect(panel.getByText(/Les profils ont changé/)).toBeVisible()
  await expect(panel.getByLabel("Renommer Cinéma")).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem("eq:B173"))).toEqual(latest)
})

test("sharing remains optional and cancelled or rejected shares keep the local PNG", async ({
  page,
}) => {
  const panel = await openLibrary(page)
  await page.evaluate(() => {
    let attempt = 0
    Object.defineProperty(navigator, "canShare", { value: () => true })
    Object.defineProperty(navigator, "share", {
      value: async () => {
        throw new DOMException("share", attempt++ ? "NotAllowedError" : "AbortError")
      },
    })
  })
  await panel.getByLabel("Nom du profil").fill("Essai")
  await panel.getByText("Créer le QR").click()
  await panel.getByText("Partager le QR").click()
  await expect(panel.getByText(/Partage indisponible/)).toHaveCount(0)
  await panel.getByText("Partager le QR").click()
  await expect(panel.getByText(/Partage indisponible/)).toBeVisible()
  await expect(panel.getByText("Télécharger le PNG")).toBeEnabled()
  await panel.getByLabel("Nom du profil").fill("Autre")
  await expect(panel.getByText("Partager le QR")).toHaveCount(0)
})
