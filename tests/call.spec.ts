import { test, expect, type Page } from "@playwright/test"
import { mockSerial } from "./mockSerial"

async function connect(page: Page, mode: "normal" | "denied" | "other" = "normal") {
  await page.addInitScript((mode) => {
    let routed = false
    const media = Object.assign(new EventTarget(), {
      async enumerateDevices() {
        document.body.dataset.scanned = "yes"
        const label = mode === "other" ? "Ear (3a)" : "Nothing Ear (3)"
        return [
          { kind: "audioinput", deviceId: "default", label: routed ? label : "Built-in" },
          { kind: "audioinput", deviceId: "headset", label },
        ]
      },
      async getUserMedia(options: MediaStreamConstraints) {
        const constraint = options.audio as MediaTrackConstraints
        document.body.dataset.requested = JSON.stringify(constraint.deviceId)
        if (mode === "denied") throw new DOMException("Permission denied", "NotAllowedError")
        const source = new AudioContext()
        const tone = source.createOscillator()
        const volume = source.createGain()
        const dest = source.createMediaStreamDestination()
        volume.gain.value = 0
        tone.connect(volume).connect(dest)
        tone.start()
        void source.resume()
        window.addEventListener("sound", () => {
          volume.gain.value = 0.1
        })
        window.addEventListener("quiet", () => {
          volume.gain.value = 0
        })
        const track = dest.stream.getAudioTracks()[0]
        Object.defineProperty(track, "label", { value: "Nothing Ear (3)" })
        const stop = track.stop.bind(track)
        track.stop = () => {
          stop()
          void source.close()
          document.body.dataset.stopped = "yes"
        }
        return dest.stream
      },
    })
    window.addEventListener("route", () => {
      routed = true
      media.dispatchEvent(new Event("devicechange"))
    })
    Object.defineProperty(navigator, "mediaDevices", { value: media })
  }, mode)
  await mockSerial(page)
  await page.goto("/#model=B173")
  await page.getByRole("button", { name: "Connecter", exact: true }).click()
  await expect(page.getByRole("button", { name: /Mode appel/ })).toBeEnabled()
  await expect(page.locator("body")).toHaveAttribute("data-scanned", "yes")
}

test("Ear (3) suggestion uses one click to enable TALK and float live activity, then restores the previous settings", async ({
  page,
  context,
}) => {
  await connect(page)
  const prompt = page.getByRole("region", { name: "Suggestion d’appel" })
  await expect(prompt).toHaveCount(0)
  await page.evaluate(() => window.dispatchEvent(new Event("route")))
  await expect(prompt).toBeVisible()
  expect(await page.evaluate(() => document.body.dataset.requested)).toBeUndefined()
  const opened = context.waitForEvent("page")
  await prompt.getByText("Oui").click()
  const mini = await opened
  await mini.setViewportSize({ width: 330, height: 196 })
  await expect(mini.getByText("Talkie-walkie activé")).toBeVisible()
  await expect(page.locator("body")).toHaveAttribute("data-requested", '{"exact":"headset"}')
  await expect(mini.getByText("Silence", { exact: true })).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event("sound")))
  await expect(mini.getByText("Son détecté")).toBeVisible()
  await expect(page).toHaveTitle(/Son détecté/)
  expect(await mini.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(196)
  await page.evaluate(() => window.dispatchEvent(new Event("quiet")))
  await expect(mini.getByText("Silence", { exact: true })).toBeVisible()
  await mini.getByLabel("Agrandir le menu").click()
  await expect(mini.getByText("Transparence")).toBeVisible()
  await mini.getByText(/Fin d’appel/).click()
  await expect(page.locator("body")).toHaveAttribute("data-stopped", "yes")
  await expect(mini.getByText("Mode appel", { exact: true })).toBeVisible()
  await mini.close()
  await page.getByLabel("Réglages", { exact: true }).click()
  await expect(page.getByRole("switch", { name: "Super Mic du boîtier" })).toHaveAttribute(
    "aria-checked",
    "false",
  )
})

test("without picture in picture, denied microphone permission leaves the quick panel usable", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "documentPictureInPicture", { value: undefined }),
  )
  await connect(page, "denied")
  await page.getByRole("button", { name: /Mode appel/ }).click()
  const dialog = page.getByRole("dialog", { name: "Menu rapide" })
  await expect(dialog.getByText("Accès micro refusé")).toBeVisible()
  await dialog.getByText(/Fin d’appel/).click()
  await expect(dialog.getByText("Mode appel", { exact: true })).toBeVisible()
})

test("the quick menu never analyses a different input or an Ear (3a)", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "documentPictureInPicture", { value: undefined }),
  )
  await connect(page, "other")
  await page.goto("/#quick")
  await page.getByText("Activer TALK et suivre le micro").click()
  await expect(page.getByRole("dialog").getByText("Entrée Ear (3) introuvable")).toBeVisible()
  expect(await page.evaluate(() => document.body.dataset.requested)).toBeUndefined()
})

test("closing the mini window releases audio without changing the hardware gate", async ({
  page,
  context,
}) => {
  await connect(page)
  const next = context.waitForEvent("page")
  await page.getByRole("button", { name: /Mode appel/ }).click()
  const mini = await next
  await expect(mini.getByText("Silence", { exact: true })).toBeVisible()
  await mini.close()
  await expect(page.locator("body")).toHaveAttribute("data-stopped", "yes")
  await page.getByLabel("Réglages", { exact: true }).click()
  await expect(page.getByRole("switch", { name: "Mode talkie-walkie" })).toHaveAttribute(
    "aria-checked",
    "true",
  )
})

test("header links directly to the repository on narrow and desktop screens", async ({ page }) => {
  await page.goto("/")
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 820 })
    const link = page.getByRole("link", { name: "Nothing X Web sur GitHub" })
    await expect(link).toBeVisible()
    await expect(link).toHaveAttribute("href", "https://github.com/H1B0B0/nothing-x-web")
    await expect(link).toHaveAttribute("rel", /noopener/)
  }
})
test("local memo requires an explicit action and releases the mic before download", async ({ page }) => {
  await connect(page)
  await page.getByLabel("Réglages", { exact: true }).click()
  expect(await page.evaluate(() => document.body.dataset.requested)).toBeUndefined()
  await page.getByText("Enregistrer une note").click()
  await expect(page.locator("body")).toHaveAttribute("data-requested", '{"exact":"headset"}')
  await expect(page.getByText(/Enregistrement en cours/)).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event("sound")))
  await page.waitForTimeout(300)
  await page.getByText("Terminer la note").click()
  await expect(page.locator("body")).toHaveAttribute("data-stopped", "yes")
  const link = page.getByText("Télécharger la note")
  await expect(link).toHaveAttribute("href", /^blob:/)
  const url = await link.getAttribute("href")
  await page.getByText("Effacer la note").click()
  await expect(link).toHaveCount(0)
  await expect
    .poll(() =>
      page.evaluate(
        (u) =>
          fetch(u!).then(
            () => false,
            () => true,
          ),
        url,
      ),
    )
    .toBe(true)
})
test("memo refuses a different model and never falls back to the default device", async ({ page }) => {
  await connect(page, "other")
  await page.getByLabel("Réglages", { exact: true }).click()
  await page.getByText("Enregistrer une note").click()
  await expect(page.getByText(/Enregistrement indisponible/)).toBeVisible()
  expect(await page.evaluate(() => document.body.dataset.requested)).toBeUndefined()
})
