import { test, expect } from "@playwright/test"

test("watch profile selection, live battery and notification cleanup", async ({ page }) => {
  await page.addInitScript(() => {
    const battery = Object.assign(new EventTarget(), {
      properties: { notify: true, read: true },
      value: new DataView(Uint8Array.of(72).buffer),
      readValue: async () => battery.value,
      startNotifications: async () => {
        window.addEventListener("next-level", () => {
          battery.value = new DataView(Uint8Array.of(71).buffer)
          battery.dispatchEvent(new Event("characteristicvaluechanged"))
        })
      },
    })
    const remove = battery.removeEventListener.bind(battery)
    battery.removeEventListener = (...args: Parameters<typeof remove>) => {
      remove(...args)
      document.body.dataset.cleaned = "true"
    }
    const device = {
      id: "local-test",
      name: "CMF Watch Pro 2-ABCD",
      gatt: {
        connect: async () => ({
          disconnect() {},
          getPrimaryService: async (service: number) => ({
            getCharacteristic: async (id: number) => {
              if (service === 0x180f && id === 0x2a19) return battery
              if (service === 0x180a && id === 0x2a24)
                return {
                  readValue: async () => new DataView(new TextEncoder().encode("34F7285116").buffer),
                }
              throw Error()
            },
          }),
        }),
      },
    }
    Object.defineProperty(navigator, "bluetooth", {
      value: { getDevices: async () => [device], requestDevice: async () => device },
    })
  })
  await page.goto("/#model")
  await page.getByText("Montres CMF", { exact: true }).click()
  await expect(page.getByRole("button", { name: /D39[589]/ })).toHaveCount(3)
  await page.getByRole("button", { name: /D395/ }).click()
  await expect(page.getByText(/La référence ne correspond pas/)).toBeVisible()
  await page.getByRole("searchbox").fill("D398")
  await expect(page.getByRole("button", { name: /D39[589]/ })).toHaveCount(1)
  await page.evaluate(() => delete document.body.dataset.cleaned)
  await page.getByRole("button", { name: /Déjà autorisée/ }).click()
  await expect(page.getByRole("heading", { name: "CMF Watch Pro 2" })).toBeVisible()
  await expect(page.locator("main img[src='/variants/D398-blue.webp']").first()).toBeVisible()
  await expect(page.getByText("72%")).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event("next-level")))
  await expect(page.getByText("71%")).toBeVisible()
  await page.getByLabel("Déconnecter la montre").click()
  await expect(page.locator("body")).toHaveAttribute("data-cleaned", "true")
})

test("on narrow screens the two EQ editors remain distinct and respect spatial mode", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 720 })
  await page.goto("/")
  await page.getByRole("button", { name: "Essayer la démo" }).click()
  await page.getByRole("button", { name: "Réglages", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("button", { name: "Égaliseur personnalisé" }).click()
  await dialog.getByRole("slider").first().press("ArrowRight")
  await dialog.getByRole("button", { name: "Appliquer" }).click()
  await dialog.getByRole("switch", { name: "Égaliseur avancé" }).click()
  await expect(dialog.getByLabel("Audio spatial")).toBeDisabled()
  await dialog.getByRole("button", { name: "Bande 8" }).click()
  await dialog.getByRole("slider").first().press("ArrowRight")
  await dialog.getByRole("button", { name: "Appliquer" }).click()
  await expect(dialog.getByRole("button", { name: "Appliquer" })).toBeDisabled()
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
})

test("watch channel check reads only properties and copies no device name or personal data", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 760 })
  await page.addInitScript(() => {
    const gatt = {
      connected: true,
      connect: async () => gatt,
      disconnect() {},
      getPrimaryService: async (id: number | string) => {
        if (id === 0xffd0) throw new DOMException("grant", "SecurityError")
        if (typeof id === "string") throw new DOMException("missing", "NotFoundError")
        return {
          getCharacteristic: async (key: number) => {
            const heart = id === 0x180d && key === 0x2a37
            if (id !== 0xfff0 && !heart) throw Error()
            return {
              properties: heart
                ? { notify: true, indicate: false, read: true }
                : { notify: key === 0xfff1, writeWithoutResponse: key === 0xfff2 },
              get value() {
                document.body.dataset.unexpected = "cached value"
                return new DataView(Uint8Array.of(0, 71).buffer)
              },
              addEventListener() {
                document.body.dataset.unexpected = "listener"
              },
              readValue() {
                document.body.dataset.unexpected = "read"
              },
              writeValue() {
                document.body.dataset.unexpected = "write"
              },
              startNotifications() {
                document.body.dataset.unexpected = "listen"
              },
            }
          },
        }
      },
    }
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          document.body.dataset.report = text
        },
      },
    })
    Object.defineProperty(navigator, "bluetooth", {
      value: { requestDevice: async () => ({ name: "CMF Watch Pro 2-ABCD", id: "sensitive", gatt }) },
    })
  })
  await page.goto("/#model")
  await page.getByText("Montres CMF", { exact: true }).click()
  await page.getByText("Rechercher à proximité", { exact: true }).click()
  await page.getByText("Diagnostic Bluetooth").click()
  await page.getByRole("button", { name: "Vérifier les services" }).click()
  await expect(page.getByText("180D/2A37")).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await page.getByRole("button", { name: "Copier le bilan" }).click()
  const form = page.getByRole("link", { name: "Signaler la compatibilité sur GitHub" })
  await expect(form).toHaveAttribute(
    "href",
    "https://github.com/H1B0B0/nothing-x-web/issues/new?template=device-compatibility.yml",
  )
  await expect(form).toHaveAttribute("rel", /noreferrer/)
  await expect(page.locator("body")).toHaveAttribute(
    "data-report",
    [
      "Nothing X Web · D398",
      "Commandes FFF0 · Exposé",
      "Association FFD0 · Accès refusé",
      "Cadrans FFE0 · Absent",
      "Jumelage Watch Pro 2 77D4 · Absent",
      "Capteur cardiaque 180D/2A37 · Exposé · notify=1 indicate=0 read=1",
    ].join("\n"),
  )
  expect(await page.locator("body").getAttribute("data-unexpected")).toBeNull()
})

test("returning from transparency restores strength and Ear (stick) has a two-way selector", async ({
  page,
}) => {
  await page.goto("/")
  await page.getByRole("button", { name: "Essayer la démo" }).click()
  const button = (name: string) => page.getByRole("button", { name, exact: true })
  await button("Adaptatif").click()
  await button("Transparence").click()
  await button("Réduction").click()
  await expect(button("Adaptatif")).toHaveAttribute("aria-pressed", "true")
  await page.getByRole("button", { name: /Appareil/ }).click()
  await page.getByRole("searchbox").fill("stick")
  await page.getByRole("button", { name: /B157/ }).click()
  await page.keyboard.press("Escape")
  await expect(button("Transparence")).toHaveCount(0)
  await button("Désactivé").first().click()
  await expect(button("Réduction")).toHaveAttribute("aria-pressed", "false")
  await button("Réduction").click()
  await expect(button("Réduction")).toHaveAttribute("aria-pressed", "true")
})

test("case in-call actions keep the media gesture unchanged", async ({ page }) => {
  await page.goto("/")
  await page.getByRole("button", { name: "Essayer la démo" }).click()
  await page.getByRole("button", { name: /Appareil/ }).click()
  await page.getByRole("searchbox").fill("B172")
  await page.getByRole("button", { name: /B172/ }).click()
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: "Commandes", exact: true }).click()
  await page.getByRole("button", { name: "Boîtier en appel" }).click()
  const gesture = page.getByRole("combobox").first()
  await gesture.selectOption("25")
  await page.getByRole("button", { name: "Boîtier", exact: true }).click()
  await expect(page.getByRole("combobox").nth(1)).toHaveValue("2")
  await page.getByRole("button", { name: "Boîtier en appel" }).click()
  await expect(gesture).toHaveValue("25")
})
