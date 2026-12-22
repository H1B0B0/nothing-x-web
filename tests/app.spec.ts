import { expect, test, type Page } from "@playwright/test"
import { encode } from "../src/device/protocol.ts"

async function home(page: Page) {
  await expect(page.getByRole("heading", { name: "Aucun appareil connecté" })).toBeVisible()
  await expect(
    page.locator("main").getByText(/Mode démo|[0-9]+%|Transparence|Push-to-talk/),
  ).toHaveCount(0)
  await expect(page.getByLabel("Mini-fenêtre")).toHaveCount(0)
}

async function demo(page: Page) {
  await page.getByRole("button", { name: "Essayer la démo" }).click()
  await expect(page.getByText("Mode démo")).toBeVisible()
}

async function connect(page: Page) {
  await page.getByRole("button", { name: "Ajouter un appareil" }).click()
  await page.getByRole("button", { name: "Connecter", exact: true }).click()
}

test("demo panel, theme and gestures", async ({ page }) => {
  await page.goto("/")
  await home(page)
  await demo(page)
  await page.getByText("Basses", { exact: true }).click()
  await expect(page.getByText("Basses", { exact: true })).toHaveAttribute("aria-pressed", "true")
  await page.getByRole("button", { name: "Transparence" }).click()
  await expect(page.getByText(/ambiants/)).toBeVisible()
  await page.getByLabel("Thème clair").click()
  await page.getByRole("button", { name: "Commandes", exact: true }).click()
  await page.getByRole("button", { name: "Boîtier" }).click()
  await page.getByLabel("Appui long", { exact: false }).selectOption("11")
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: /Appareil/ }).click()
  await page.getByText("Noir", { exact: true }).click()
  await page.getByLabel("Modèle").selectOption("B172")
  await page.keyboard.press("Escape")
  await expect(page.getByText("Dirac")).toBeVisible()
  await page.reload()
  await expect(page.getByLabel("Thème sombre")).toBeVisible()
  await home(page)
  await demo(page)
  await expect(page.getByText("CMF Buds Pro 2")).toBeVisible()
})

test("push-to-talk releases on keyboard, pointer cancellation and blur", async ({ page }) => {
  await page.goto("/")
  await home(page)
  await demo(page)
  const mic = page.getByLabel("Maintenir pour parler")
  await expect(mic).toBeVisible()
  await page.keyboard.down("Space")
  await expect(mic).toHaveAttribute("aria-pressed", "true")
  await page.keyboard.up("Space")
  await expect(mic).toHaveAttribute("aria-pressed", "false")
  await mic.hover()
  await page.mouse.down()
  await expect(mic).toHaveAttribute("aria-pressed", "true")
  await page.mouse.move(0, 0)
  await page.mouse.up()
  await expect(mic).toHaveAttribute("aria-pressed", "false")
  await mic.focus()
  await page.keyboard.down("Enter")
  await page.evaluate(() => window.dispatchEvent(new Event("blur")))
  await expect(mic).toHaveAttribute("aria-pressed", "false")
})

test("manifest, offline reload and shortcut", async ({ page, context }) => {
  await page.goto("/")
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  const manifest = await page.evaluate(async () => await (await fetch("/manifest.webmanifest")).json())
  expect(manifest.display).toBe("standalone")
  expect(manifest.shortcuts[0].url).toBe("/#talk")
  await context.setOffline(true)
  await page.reload()
  await home(page)
  await expect
    .poll(() =>
      page
        .locator("img")
        .evaluateAll((images) => images.every((i) => (i as HTMLImageElement).naturalWidth > 0)),
    )
    .toBe(true)
  await page.goto("/#talk")
  await expect(page.getByRole("dialog", { name: "Ajouter un appareil" })).toBeVisible()
  await expect(page.getByText("Détecter les appuis")).toHaveCount(0)
})

test("small screens stay inside viewport", async ({ page }) => {
  await page.goto("/")
  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 820 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await home(page)
    await page.getByRole("button", { name: "Ajouter un appareil" }).click()
    await page.getByLabel("Modèle").selectOption("B195")
    await page.keyboard.press("Escape")
    await demo(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await page.getByRole("button", { name: "Quitter la démo" }).click()
  }
})

test("model and gesture menus keep their chevrons centred and inset", async ({ page }) => {
  async function checkMenus() {
    const menus = page.locator("select")
    await expect(menus.first()).toBeVisible()
    for (const menu of await menus.all()) {
      const field = (await menu.boundingBox())!
      const icon = (await menu.locator("+ svg").boundingBox())!
      expect(field.x + field.width - icon.x - icon.width).toBeCloseTo(16)
      expect(field.y + field.height / 2).toBeCloseTo(icon.y + icon.height / 2)
      await expect(menu).toHaveCSS("appearance", "none")
    }
  }
  await page.goto("/")
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    await page.getByRole("button", { name: "Ajouter un appareil" }).click()
    await checkMenus()
    await page.keyboard.press("Escape")
    await demo(page)
    await page.getByText("Commandes", { exact: true }).click()
    await checkMenus()
    await page.keyboard.press("Escape")
    await page.getByLabel("Quitter la démo").click()
  }
})

async function mockSerial(page: Page, initial = true) {
  const samples = [
    encode(1, [0x4007, [3, 2, 79, 3, 83, 4, 45]]),
    encode(2, [0x401e, [1, 1, 0]]),
    encode(3, [0x401e, [1, 7, 0]]),
    encode(4, [0x60ab, [1]]),
    encode(5, [0x60ab, [0]]),
    encode(6, [0x405e, [0]]),
    encode(7, [0x405e, [1]]),
    encode(8, [0x4060, [0]]),
    encode(9, [0x4060, [1]]),
  ].map((x) => [...x])
  await page.addInitScript(
    ({ frames, initial }) => {
      let controller: ReadableStreamDefaultController
      let anc = 1
      let mic = 0
      let walkie = 0
      let reads = 0
      let batteryId = 1
      // Echo the request ID like the Ear (3) firmware. Simulate the short format without CRC.
      const send = (n: number, id?: number) => {
        if (id === undefined) return controller.enqueue(Uint8Array.from(frames[n]))
        const reply = Uint8Array.from(frames[n].slice(0, -2))
        reply[1] = 0x40
        reply[7] = id
        controller.enqueue(reply)
      }
      const serial = {
        requestPort: async (options: SerialPortRequestOptions) => {
          if (!options.filters?.length) throw Error()
          const port = Object.assign(new EventTarget(), {
            open: async () => {},
            close: async () => {},
            readable: new ReadableStream({
              start(c) {
                controller = c
              },
            }),
            writable: new WritableStream({
              write(bytes: Uint8Array) {
                const cmd = bytes[3] + bytes[4] * 256
                if (cmd === 0xc007) batteryId = bytes[7]
                if (cmd === 0xc007 && initial) {
                  send(0, batteryId)
                  if (++reads === 2) document.body.dataset.checked = "yes"
                }
                if (cmd === 0xc05e) send(5 + mic, bytes[7])
                if (cmd === 0xc060) send(7 + walkie, bytes[7])
                if (cmd === 0xf05f) mic = bytes[8]
                if (cmd === 0xf061 && mic) walkie = bytes[8]
                if (cmd === 0xc01e) send(anc, bytes[7])
                if (cmd === 0xf00f && bytes[9] === 7) anc = 2
              },
            }),
          })
          window.addEventListener("drop-test", () => port.dispatchEvent(new Event("disconnect")))
          return port
        },
      }
      window.addEventListener("battery-test", () => send(0, batteryId))
      Object.defineProperty(navigator, "serial", { value: serial })
      window.addEventListener("press-test", () => send(3))
      window.addEventListener("release-test", () => send(4))
    },
    { frames: samples, initial },
  )
  await page.goto("/")
}

test("cancelling the browser picker leaves no simulated device", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "serial", {
      value: {
        requestPort: async () => {
          throw new DOMException("cancel", "NotFoundError")
        },
      },
    }),
  )
  await page.goto("/")
  await connect(page)
  await home(page)
  await expect(page.getByRole("alert")).toHaveCount(0)
})

test("a silent serial port times out and never enables controls", async ({ page }) => {
  await page.clock.install()
  await mockSerial(page, false)
  await connect(page)
  await expect(page.getByText("Connexion en cours…")).toBeVisible()
  await page.clock.fastForward(11000)
  await home(page)
  await expect(page.getByRole("alert")).toContainText("sans réponse")
})

test("wait for a valid device response and clear an open panel on Bluetooth loss", async ({ page }) => {
  await mockSerial(page, false)
  await connect(page)
  await expect(page.getByText("Connexion en cours…")).toBeVisible()
  await expect(page.getByRole("button", { name: "Transparence" })).toHaveCount(0)
  await page.evaluate(() => window.dispatchEvent(new Event("battery-test")))
  await expect(page.getByText("79%")).toBeVisible()
  await page.getByLabel("Configurer le push-to-talk").click()
  await page.evaluate(() => window.dispatchEvent(new Event("drop-test")))
  await home(page)
  await expect(page.getByRole("dialog")).toHaveCount(0)
})

test("TALK reports silence and distinguishes unrelated data from presses", async ({ page }) => {
  await page.clock.install()
  await mockSerial(page, false)
  await connect(page)
  await page.evaluate(() => window.dispatchEvent(new Event("battery-test")))
  await page.getByLabel("Configurer le push-to-talk").click()
  await page.clock.runFor(1500)
  const start = page.getByText("Détecter les appuis")
  await start.click()
  await expect(page.getByText("Écoute en cours")).toBeVisible()
  await page.clock.fastForward(12500)
  await expect(page.getByText(/Aucune donnée reçue/)).toBeVisible()
  await expect(page.getByRole("button", { name: "Copier le diagnostic" })).toBeVisible()
  await start.click()
  await page.evaluate(() => window.dispatchEvent(new Event("battery-test")))
  await page.clock.fastForward(12500)
  await expect(page.getByText(/Les Ear \(3\) répondent/)).toBeVisible()
  await page.getByText("Voir le rapport local").click()
  await expect(page.locator("pre")).toContainText("0x4007")
  await expect(page.locator("pre")).not.toContainText("79%")
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"])
  await page.getByText("Copier le diagnostic").click()
  await expect(page.getByText("Diagnostic copié")).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    await page.locator("pre").textContent(),
  )
  await expect(page.getByText("Utiliser ce signal pour TALK")).toHaveCount(0)
})

test("local timing details report the confirmed sound command and clear on loss", async ({ page }) => {
  await mockSerial(page)
  await page.goto("/")
  await connect(page)
  const button = page.getByRole("button", { name: "Transparence" })
  await button.click()
  await expect(button).toHaveAttribute("aria-busy", "false")
  await page.getByLabel("Réglages", { exact: true }).click()
  await page.getByText("Délais Bluetooth").click()
  const details = page.getByRole("dialog").locator("details")
  await expect(details).toContainText("Contrôle du bruit")
  await expect(details.locator("dd").last()).toHaveText(/^\d+ ms$/)
  await page.evaluate(() => window.dispatchEvent(new Event("drop-test")))
  await home(page)
  await page.getByLabel("Réglages", { exact: true }).click()
  await expect(page.getByText("Délais Bluetooth")).toHaveCount(0)
})

test("mock Web Serial reads, writes, learns an unknown push and disconnects", async ({ page }) => {
  await mockSerial(page)
  await page.goto("/?test=talk#talk")
  await page.getByRole("button", { name: "Connecter", exact: true }).click()
  await expect(page.getByRole("dialog", { name: "Push-to-talk" })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.getByText("79%")).toBeVisible()
  await page.getByRole("button", { name: "Transparence" }).click()
  await expect(page.getByText(/ambiants/)).toBeVisible()
  await page.getByLabel("Configurer le push-to-talk").click()
  await page.getByText("Détecter les appuis").click()
  await page.waitForFunction(() => document.body.dataset.checked === "yes")
  for (const type of ["press", "release", "press", "release"])
    await page.evaluate((type) => window.dispatchEvent(new Event(type + "-test")), type)
  const relayEvents: string[] = []
  await page.route("http://127.0.0.1:39173/**", async (route) => {
    const req = route.request()
    if (req.method() === "POST" && req.headers().authorization === "Bearer local-test") {
      relayEvents.push(new URL(req.url()).pathname)
    }
    await route.fulfill({
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "http://127.0.0.1:4210",
        "Access-Control-Allow-Headers": "authorization",
        "Access-Control-Allow-Methods": "POST",
      },
    })
  })
  await expect(page.locator("pre")).toContainText("Réponse batterie ou firmware · oui")
  await page.getByRole("button", { name: "F9", exact: true }).click()
  await page.getByText(/Comment envoyer la touche/).click()
  await page.getByLabel("Code du relais").fill("local-test")
  await page.getByRole("button", { name: "Associer", exact: true }).click()
  await expect(page.getByText("Dissocier Discord")).toBeVisible()
  expect(relayEvents).toEqual(["/Discord/F9/check"])
  await page.getByText("Utiliser ce signal pour TALK").click()
  await page.keyboard.press("Escape")
  await page.evaluate(() => window.dispatchEvent(new Event("press-test")))
  await expect(page.getByText(/Boîtier actif/)).toBeVisible()
  await expect.poll(() => relayEvents).toContain("/Discord/F9/down")
  await page.evaluate(() => window.dispatchEvent(new Event("release-test")))
  await expect.poll(() => relayEvents.at(-1)).toBe("/Discord/F9/up")
  await expect(page.getByLabel("Maintenir pour parler")).toHaveAttribute("aria-pressed", "false")
  await page.getByText("Déconnecter").click()
  await home(page)
})

test("mini-window shares device state with main controls", async ({ page, context }) => {
  await page.goto("/")
  test.skip(
    !(await page.evaluate(() => "documentPictureInPicture" in window)),
    "Document PiP unavailable",
  )
  await home(page)
  await demo(page)
  const opened = context.waitForEvent("page")
  await page.getByLabel("Mini-fenêtre").click()
  const mini = await opened
  await mini.setViewportSize({ width: 370, height: 265 })
  await expect(mini.getByText("Transparence")).toBeVisible()
  await mini.evaluate(() => document.fonts.ready)
  await mini.getByText("Transparence").click()
  await expect(page.getByRole("button", { name: "Transparence" })).toHaveAttribute(
    "aria-pressed",
    "true",
  )
  await page.getByText("Désactivé").click()
  await expect(mini.getByText("Désactivé")).toHaveAttribute("aria-pressed", "true")
  expect(await mini.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(265)
  await mini.close()
  await expect(page.getByLabel("Mini-fenêtre")).toHaveAttribute("aria-pressed", "false")
})

test("TALK is exclusive to Ear (3) and remembers the outgoing key", async ({ page }) => {
  await page.goto("/")
  await demo(page)
  await page.getByLabel("Configurer le push-to-talk").click()
  await page.getByText("F9", { exact: true }).click()
  await expect(page.locator("kbd")).toHaveText("F9")
  await page.reload()
  await demo(page)
  await page.getByLabel("Configurer le push-to-talk").click()
  await expect(page.getByRole("button", { name: "F9", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  )
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: /Appareil/ }).click()
  await page.getByLabel("Modèle").selectOption("B155")
  await page.keyboard.press("Escape")
  await expect(page.getByText("Push-to-talk")).toHaveCount(0)
  await page.goto("/#talk")
  await expect(page.getByRole("dialog", { name: "Appareil" })).toBeVisible()
})

test("watch reads only standard battery and firmware services, then disconnects", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "bluetooth", {
      value: {
        requestDevice: async () => ({
          name: "CMF Watch Pro 2",
          gatt: {
            connect: async () => ({
              getPrimaryService: async (service: number) => ({
                getCharacteristic: async (id: number) => ({
                  readValue: async () => {
                    if (service === 0x180f && id === 0x2a19)
                      return new DataView(Uint8Array.of(74).buffer)
                    if (service === 0x180a && id === 0x2a26)
                      return new DataView(new TextEncoder().encode("1.2.3").buffer)
                    throw Error()
                  },
                }),
              }),
              disconnect: () => {
                document.body.dataset.disconnected = "yes"
              },
            }),
          },
        }),
      },
    })
  })
  await page.goto("/#model")
  await page.getByText(/Montres CMF/).click()
  await page.getByText("Choisir une montre").click()
  await expect(page.getByText("CMF Watch Pro 2 · 74% · Firmware 1.2.3")).toBeVisible()
  await expect(page.locator("body")).toHaveAttribute("data-disconnected", "yes")
})

async function meterSetup(page: Page, name = "Nothing Ear (3)") {
  await page.addInitScript((label) => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => {
        document.body.dataset.mic = "opened"
        const ctx = new AudioContext()
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        const sink = ctx.createMediaStreamDestination()
        gain.gain.value = 0
        osc.connect(gain).connect(sink)
        osc.start()
        const track = sink.stream.getAudioTracks()[0]
        Object.defineProperty(track, "label", { value: label })
        const stop = track.stop.bind(track)
        track.stop = () => {
          stop()
          void ctx.close()
          document.body.dataset.mic = "stopped"
        }
        window.addEventListener("sound-test", () => {
          gain.gain.value = 0.4
        })
        window.addEventListener("quiet-test", () => {
          gain.gain.value = 0
        })
        return sink.stream
      },
    })
  }, name)
  await mockSerial(page)
  await connect(page)
  const toggle = page.getByRole("switch", { name: "Talkie-walkie du boîtier" })
  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-checked", "true")
  await expect(page.locator("body")).not.toHaveAttribute("data-mic", "opened")
  await page.getByLabel("Activer le voyant micro").click()
}

test("microphone indicator follows local audio without simulating TALK and closes on disconnect", async ({
  page,
}) => {
  await meterSetup(page)
  await expect(page).toHaveTitle("Silence · Nothing X Web")
  await page.evaluate(() => window.dispatchEvent(new Event("sound-test")))
  await expect(page).toHaveTitle("Micro actif · Nothing X Web")
  await expect(page.getByLabel("Maintenir pour parler")).toHaveCount(0)
  await expect(page.getByText("Ear (3) · Niveau local")).toBeVisible()
  await page.setViewportSize({ width: 320, height: 760 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await page.evaluate(() => window.dispatchEvent(new Event("drop-test")))
  await expect(page.locator("body")).toHaveAttribute("data-mic", "stopped")
  await expect(page).toHaveTitle(/^Nothing X Web/)
})

test("wrong mic is immediately released", async ({ page }) => {
  await meterSetup(page, "Built-in Microphone")
  await expect(page.locator("body")).toHaveAttribute("data-mic", "stopped")
  await expect(page.getByRole("alert")).toContainText("Choisissez les Ear")
})

test("walkie automatic activation is opt-in and does not request the browser microphone", async ({
  page,
}) => {
  await mockSerial(page)
  await connect(page)
  const toggle = page.getByRole("switch", { name: "Talkie-walkie du boîtier" })
  await expect(toggle).toHaveAttribute("aria-checked", "false")
  await page.getByLabel("Configurer le push-to-talk").click()
  await page.getByRole("switch", { name: "Activer à la connexion" }).click()
  await page.keyboard.press("Escape")
  await expect(toggle).toHaveAttribute("aria-checked", "true")
  await page.reload()
  await connect(page)
  await expect(toggle).toHaveAttribute("aria-checked", "true")
  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-checked", "false")
  await expect(page.getByLabel("Activer le voyant micro")).toHaveCount(0)
})

test("floating microphone shows sound, then silence, then stops the track", async ({
  page,
  context,
}) => {
  await meterSetup(page)
  test.skip(
    !(await page.evaluate(() => "documentPictureInPicture" in window)),
    "Document PiP unavailable",
  )
  const opened = context.waitForEvent("page")
  await page.getByLabel("Détacher le voyant").click()
  const hud = await opened
  await hud.setViewportSize({ width: 290, height: 86 })
  await expect(hud.getByRole("status")).toHaveText("Silence")
  await hud.evaluate(() => document.fonts.ready)
  expect(await hud.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(290)
  expect(await hud.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(86)
  await page.evaluate(() => window.dispatchEvent(new Event("sound-test")))
  await expect(hud.getByRole("status")).toHaveText("Micro actif")
  await page.evaluate(() => window.dispatchEvent(new Event("quiet-test")))
  await expect(hud.getByRole("status")).toHaveText("Silence")
  await hud.getByLabel("Arrêter le voyant micro").click()
  await expect(page.locator("body")).toHaveAttribute("data-mic", "stopped")
  await expect.poll(() => hud.isClosed()).toBe(true)
})
