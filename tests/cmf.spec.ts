import { test, expect, type Page } from "@playwright/test"
import { createCipheriv, createDecipheriv, createHash } from "node:crypto"
import { crc32 } from "node:zlib"

// Synthetic owner and watch, separate Node implementation of the wire format.
const example = Buffer.alloc(16, 0x21)
const iv = Buffer.from("5051525354555657606162636465665a", "hex")
async function connect(
  page: Page,
  mode: "ready" | "silent" | "denied" | "stale" | "wrong" = "ready",
  id = "D398",
) {
  let key = Buffer.from(example)
  let wake = 0,
    reads = 0,
    paused = false
  const log: number[] = []
  await page.exposeFunction("cmfResponse", (array: number[]) => {
    const packet = Buffer.from(array)
    const family = packet.readUInt16BE(3),
      cmd = packet.readUInt16BE(9)
    log.push(family * 65536 + cmd)
    const decoder = createDecipheriv("aes-128-cbc", key, iv)
    const plain = Buffer.concat([decoder.update(packet.subarray(11)), decoder.final()])
    const payload = plain.subarray(0, -4)
    expect(plain.readUInt32LE(plain.length - 4)).toBe(crc32(payload))
    function reply(command: number, body: number[], group = family) {
      const data = Buffer.alloc(body.length + 4)
      data.set(body)
      data.writeUInt32LE(crc32(Buffer.from(body)), body.length)
      const cipher = createCipheriv("aes-128-cbc", key, iv)
      const response = Buffer.concat([cipher.update(data), cipher.final()])
      const h = Buffer.from("f500000000000100010000", "hex")
      h.writeUInt16BE(response.length, 1)
      h.writeUInt16BE(group, 3)
      h.writeUInt16BE(command, 9)
      return [...h, ...response]
    }
    if (cmd === 0x8049) return mode === "denied" ? reply(0xa061, [0]) : reply(0x49, [0, 1, 2, 3, 4, 5])
    if (cmd === 0x804b) {
      const nonce = Buffer.alloc(16, 4)
      const response = reply(0x4c, [...nonce])
      key = Buffer.from(createHash("sha256").update(nonce).update(key).digest().subarray(0, 16))
      return response
    }
    if (cmd === 0x804d) return reply(4, [1])
    if (family === 0x5c) return mode === "silent" ? [] : reply(1, [86, 0])
    if (family === 0x62 && cmd === 2) {
      reads++
      return reply(1, [mode === "stale" && reads > 1 ? 1 : wake])
    }
    if (family === 0x62 && cmd === 1) {
      if (mode !== "wrong") wake = payload[0]
      return reply(3, [])
    }
    if (cmd === 0x905c) {
      expect(payload.length).toBe(131)
      expect(payload.includes("secret")).toBe(false)
      if (payload[0] === 2 && !paused) {
        paused = true
        return [...reply(0xa05c, []), ...reply(0xa05d, [1, 0])]
      }
      return reply(0xa05c, [])
    }
    if (cmd === 0x8005) return reply(5, [1])
    if (cmd === 0x9057) {
      const hr = Buffer.alloc(8)
      hr.writeUInt32LE(1750000000)
      hr.writeUInt32LE(81, 4)
      return [...reply(0xa057, Array(8).fill(0)), ...reply(1, [...hr], 0x53), ...reply(5, [2])]
    }
    throw Error("Unexpected command")
  })
  await page.addInitScript((model) => {
    const rx = Object.assign(new EventTarget(), {
      value: new DataView(new ArrayBuffer(0)),
      properties: { notify: true },
      startNotifications: async () => {
        document.body.dataset.listen = "1"
      },
      stopNotifications: async () => {
        document.body.dataset.listen = "0"
      },
    })
    const tx = {
      properties: { write: true },
      writeValueWithResponse: async (data: Uint8Array) => {
        const result = await (
          window as unknown as { cmfResponse: (d: number[]) => Promise<number[]> }
        ).cmfResponse([...data])
        if (!result.length) return
        rx.value = new DataView(Uint8Array.from(result).buffer)
        rx.dispatchEvent(new Event("characteristicvaluechanged"))
      },
    }
    const server = {
      connected: true,
      disconnect() {},
      getPrimaryService: async (service: number) => {
        if (service !== 0xfff0) throw Error()
        return { getCharacteristic: async (c: number) => (c === 0xfff1 ? rx : tx) }
      },
    }
    const device = {
      id: "test-watch",
      name:
        model === "D398" ? "CMF Watch Pro 2" : model === "D395" ? "CMF Watch Pro" : "CMF Watch 3 Pro",
      gatt: { connect: async () => server },
    }
    Object.defineProperty(navigator, "bluetooth", {
      value: { getDevices: async () => [device], requestDevice: async () => device },
    })
  }, id)
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto("/#model")
  await page.getByText("Montres CMF", { exact: true }).click()
  await page.getByRole("button", { name: id, exact: false }).click()
  await page.getByText("Commandes CMF · Expérimental").click()
  const input = page.getByLabel("Clé CMF")
  await input.fill("no")
  await page.getByText("Ouvrir la session CMF").click()
  await expect(page.getByText("La clé doit contenir", { exact: false })).toBeVisible()
  expect(log).toEqual([])
  await expect(page.locator("body")).not.toHaveAttribute("data-listen", "1")
  await input.fill(example.toString("hex"))
  await page.getByText("Ouvrir la session CMF").click()
  page.on("dialog", (dialog) => dialog.accept())
  return log
}
for (const model of ["D398", "D395", "D399"]) {
  test("private session is opt-in, readback and history are scoped to " + model, async ({ page }) => {
    const commands = await connect(page, "ready", model)
    await expect(page.getByText(/Batterie CMF · 86/)).toBeVisible()
    await expect(page.getByText("Notification de test")).toHaveCount(model === "D399" ? 0 : 1)
    expect(commands).toEqual([0xffff8049, 0xffff804b, 0xffff804d, 0x5c0001])
    await page.getByText("Lire sur la montre").click()
    await page.getByRole("checkbox", { name: "Lever du poignet" }).check()
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click()
    await expect(page.getByText(/Valeur vérifiée sur la montre/)).toBeVisible()
    expect(commands.slice(4)).toEqual([0x620002, 0x620002, 0x620001, 0x620002])
    await page.getByText("Lire mon historique").click()
    await expect(page.getByText(/81 bpm/)).toBeVisible()
    expect(await page.evaluate(() => document.body.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
    await page.getByText("Fermer la session", { exact: true }).click()
    await expect(page.getByLabel("Clé CMF")).toHaveValue("")
    await expect(page.locator("body")).toHaveAttribute("data-listen", "0")
    await expect(page.getByText(/81 bpm/)).toHaveCount(0)
    expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
      example.toString("hex"),
    )
  })
}
for (const mode of ["stale", "wrong"] as const) {
  test("watch edits handle " + mode + " replies", async ({ page }) => {
    const log = await connect(page, mode)
    await page.getByText("Lire sur la montre").click()
    await page.getByRole("checkbox", { name: "Lever du poignet" }).check()
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click()
    await expect(
      page.getByText(mode === "stale" ? /montre a changé/ : /Valeur relue différente/),
    ).toBeVisible()
    expect(log.includes(0x620001)).toBe(mode === "wrong")
  })
}
test("a missing battery never sends a clock and refuses a future time", async ({ page }) => {
  const log = await connect(page, "silent")
  await page.getByText("Vérifier le décalage").click({ timeout: 11000 })
  await page.getByLabel("Date et heure lues sur la montre").fill("2038-01-01T12:00")
  await page.getByRole("checkbox").check()
  await page.getByText("Avancer à l’heure actuelle").click()
  await expect(page.getByText(/Heure refusée/)).toBeVisible()
  expect(log).toEqual([0xffff8049, 0xffff804b, 0xffff804d, 0x5c0001])
})
test("access denied closes the session without data queries", async ({ page }) => {
  const log = await connect(page, "denied")
  await expect(page.getByText(/Échange CMF non validé/)).toBeVisible()
  await expect(page.locator("body")).toHaveAttribute("data-listen", "0")
  expect(log).toEqual([0xffff8049])
})

test("local media uses a generic track number and releases the channel", async ({ page }) => {
  const log = await connect(page)
  await page.getByText("Lecteur musical").click()
  const wave = Buffer.alloc(80044, 128)
  Buffer.from(
    "52494646a438010057415645666d74201000000001000100401f0000401f0000010008006461746180380100",
    "hex",
  ).copy(wave)
  await page
    .getByLabel("Pistes locales")
    .setInputFiles({ name: "secret.wav", mimeType: "audio/wav", buffer: wave })
  await expect(page.locator("audio")).toHaveJSProperty("readyState", 4)
  await expect.poll(() => log.includes(0xffff905c)).toBe(true)
  await expect(page.locator("audio")).toHaveJSProperty("paused", true)
  await page.getByText("Quitter le lecteur").click()
  await expect(page.locator("audio")).toHaveCount(0)
  await page.getByText("Lire sur la montre").click()
  await expect(page.getByRole("checkbox", { name: "Lever du poignet" })).toBeVisible()
})
