import { test, expect } from "@playwright/test"

test("local GPX and D398 reports work offline and clear on close", async ({ page, context }) => {
  await page.setViewportSize({ width: 350, height: 750 })
  await page.goto("/#model")
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.reload()
  await context.setOffline(true)
  await page.getByText("Montres CMF", { exact: true }).click()
  const section = page.getByText("Activité · Fichiers locaux")
  await section.click()
  const input = page.getByLabel("Fichier d’activité")
  const track =
    '<gpx xmlns="http://www.topografix.com/GPX/1/1" xmlns:t="urn:tp"><trk><trkseg><trkpt lat="0" lon="0"><time>2025-01-01T10:00:00Z</time></trkpt><trkpt lat="0" lon="0.01"><time>2025-01-01T10:10:00Z</time><extensions><t:hr>87</t:hr></extensions></trkpt></trkseg></trk></gpx>'
  const open = (xml: string) =>
    input.setInputFiles({
      name: "sortie.gpx",
      mimeType: "application/gpx+xml",
      buffer: Buffer.from(xml),
    })
  await open(track)
  await expect(page.getByText("1,11 km", { exact: true })).toBeVisible()
  await expect(page.getByText("00:10:00")).toBeVisible()
  await expect(page.getByText("87 bpm")).toBeVisible()
  await page.getByText("Afficher en miles").click()
  await expect(page.getByText("0,69 mi", { exact: true })).toBeVisible()
  await open("<!DOCTYPE gpx>" + track)
  await expect(page.getByText(/Fichier trop volumineux/)).toBeVisible()
  await expect(page.getByText("87 bpm")).toHaveCount(0)
  await page.getByLabel("Format du fichier").selectOption("activity")
  const data = Buffer.alloc(32)
  data.writeUInt32LE(1700000000)
  data.writeUInt32LE(785, 4)
  data.writeUInt32LE(803, 8)
  data.writeUInt32LE(36700, 12)
  await input.setInputFiles({ name: "activity.bin", mimeType: "application/octet-stream", buffer: data })
  await expect(page.getByText("36,7 kcal")).toBeVisible()
  expect(await page.getByRole("dialog").evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThan(2)
  await section.click()
  await expect(page.getByText("36,7 kcal")).toHaveCount(0)
})
test("offline TCX shows timed pulse without GPS and rejects unsafe or malformed XML", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 350, height: 750 })
  await page.goto("/#model")
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.reload()
  await context.setOffline(true)
  await page.getByText("Montres CMF", { exact: true }).click()
  const section = page.getByText("Activité · Fichiers locaux")
  await section.click()
  await page.getByLabel("Format du fichier").selectOption("tcx")
  const input = page.getByLabel("Fichier d’activité")
  await expect(input).toHaveAttribute("accept", ".tcx")
  const open = (xml: string) =>
    input.setInputFiles({ name: "indoor.tcx", mimeType: "application/xml", buffer: Buffer.from(xml) })
  const sample = (time: string, bpm: number) =>
    `<Trackpoint><Time>${time}</Time><HeartRateBpm><Value>${bpm}</Value></HeartRateBpm></Trackpoint>`
  const session = (points: string) =>
    `<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">
      <Activities><Activity Sport="Other"><Lap><Track>${points}</Track></Lap></Activity></Activities>
    </TrainingCenterDatabase>`
  const tcx = session(
    sample("2025-01-15T13:03:00+01:00", 102) +
      sample("2025-01-15T12:01:00Z", 85) +
      sample("2025-01-15T12:02:00Z", 124) +
      sample("2025-01-15T12:04:00Z", 0) +
      sample("2025-01-15T12:05:00Z", 255) +
      sample("2025-02-30T12:05:00Z", 135) +
      sample("", 77),
  )
  await open(tcx)
  const report = page.getByRole("dialog").locator("section").filter({ hasText: "Dernier relevé" }).last()
  await expect(report.locator("time")).toHaveAttribute("datetime", "2025-01-15T12:03:00.000Z")
  await expect(report.getByText("102 bpm")).toBeVisible()
  await expect(report.locator("dd")).toHaveText(["3", "85 bpm", "103,7 bpm", "124 bpm"])
  await section.click()
  await section.click()
  await expect(page.getByText("102 bpm")).toHaveCount(0)
  await page.getByLabel("Format du fichier").selectOption("tcx")
  for (const bad of [
    "<!DOCTYPE TrainingCenterDatabase>" + tcx,
    tcx.slice(0, -2),
    session(sample("?", 75)),
  ]) {
    await open(bad)
    await expect(page.getByText(/Fichier trop volumineux/)).toBeVisible()
    await expect(page.getByText("Dernier relevé")).toHaveCount(0)
  }
})
test("heart rate notifications require a click and stop without keeping samples", async ({ page }) => {
  await page.addInitScript(() => {
    const hr = Object.assign(new EventTarget(), {
      properties: { notify: true },
      value: new DataView(Uint8Array.of(0, 83).buffer),
      async startNotifications() {
        document.body.dataset.pulse = "yes"
        hr.dispatchEvent(new Event("characteristicvaluechanged"))
      },
      async stopNotifications() {
        document.body.dataset.pulse = "no"
      },
    })
    const gatt = {
      connected: true,
      disconnect() {},
      connect: async () => gatt,
      getPrimaryService: async (id: number) => {
        if (id !== 0x180d) throw Error()
        return { getCharacteristic: async (i: number) => (i === 0x2a37 ? hr : undefined) }
      },
    }
    Object.defineProperty(navigator, "bluetooth", {
      value: { requestDevice: async () => ({ name: "CMF Watch Pro 2", id: "a", gatt }) },
    })
  })
  await page.goto("/#model")
  await page.getByText("Montres CMF", { exact: true }).click()
  await page.getByRole("button", { name: /D398/ }).click()
  const start = page.getByText("Lire le pouls")
  await expect(start).toBeVisible()
  await expect(page.locator("body")).not.toHaveAttribute("data-pulse", /.+/)
  await start.click()
  await expect(page.getByText("83 bpm")).toBeVisible()
  await page.getByText("Arrêter la lecture").click()
  await expect(page.locator("body")).toHaveAttribute("data-pulse", "no")
  await expect(page.getByText("83 bpm")).toHaveCount(0)
})
test("local EQ discovery previews without writing or overwriting saved profiles", async ({ page }) => {
  await page.goto("/")
  await page.getByRole("button", { name: "Essayer la démo" }).click()
  await page.getByRole("button", { name: "Réglages", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("switch", { name: "Égaliseur avancé" }).click()
  await dialog.getByText("Explorer des profils").click()
  await dialog.getByText("Graves ronds").click()
  const apply = dialog.getByRole("button", { name: "Appliquer" })
  await expect(apply).toBeDisabled()
  await dialog.getByText("Charger dans l’éditeur").click()
  await expect(apply).toBeEnabled()
  await expect(dialog.getByRole("slider").first()).toHaveValue("3")
  expect(await page.evaluate(() => localStorage.getItem("eq:B173"))).toBeNull()
})
