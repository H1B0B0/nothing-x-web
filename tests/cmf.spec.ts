import { test, expect, type Page } from "@playwright/test"
import { createCipheriv, createDecipheriv, createHash } from "node:crypto"
import { crc32 } from "node:zlib"

// Synthetic owner and watch, separate Node implementation of the wire format.
const example = Buffer.alloc(16, 0x21)
const iv = Buffer.from("5051525354555657606162636465665a", "hex")
const d398BatteryTrigger = [0xffff8049, 0xffff804b, 0xffff804d, 0xffff8006, 0x5c0002]
const d398WithBluetoothBattery = [...d398BatteryTrigger, 0x5c0001]
const d398History = [0x5c0002, 0xffff8005, 0xffff9057]
type WatchEvents = {
  pulse?: (time: number, bpm: number) => Promise<void>
  battery?: (body: number[]) => Promise<void>
  workout?: (cmd: number, body: number[]) => Promise<void>
  finder?: (...bodies: number[][]) => Promise<void>
}
async function connect(
  page: Page,
  mode:
    | "ready"
    | "standard"
    | "standard-cmf"
    | "standard-gated"
    | "no-pulse"
    | "silent"
    | "retry"
    | "gated"
    | "late"
    | "early"
    | "denied"
    | "stale"
    | "wrong" = "ready",
  id = "D398",
  events?: WatchEvents,
) {
  const standard = mode === "standard" || mode === "standard-cmf" || mode === "standard-gated"
  let key = Buffer.from(example)
  let wake = 0,
    reads = 0,
    paused = false
  let quiet = 0
  let advancedSleep = 1
  let intervalSeconds = 300
  let pulseRequests = 0
  const monitoring = new Map<number, number>()
  let historyRequests = 0
  let contacts: number[] = []
  const planner: Record<number, number[]> = {
    0x90a2: [1, 0, 0, 22, 0, 0, 0, 15, 0, 0, 0, 7, 0, 0, 0, 30, 0, 0, 0],
    0x90c5: [1, 0],
    0x9092: [1, 18, 0, 5, 0, 2, 0, 0, 0, 18, 1, 1, 0, 0, 0, 0, 0, 18, 2, 1, 0, 0, 0, 0, 0],
    0x906d: [1, 0, 2, 1, 2, 93, 0, 97, 0, 1, 3, 92, 0, 4, 0, 90, 2],
    0x906f: [1, 1, 14, 0],
    0x9071: [1, 0, 0, 1, 3, 1, 2, 0, 1, 5, 28, 103, 10, 0, 0, 103, 10, 0, 0, 103, 11, 0, 0],
    0x9072: [1, 0],
    0x9074: [1, 224, 1],
  }
  const wrist = new Map(
    [49, 52].map((id) => [
      id,
      [1, ...[4, 1, 2, 1, 1].flatMap((action, i) => [id, i, action, 0, 0, 0, 0, 0])],
    ]),
  )
  let answers = [2, 2, 14, 1, 0, 65, 21, 2, 0, 79, 75]
  const parts: Buffer[] = []
  const log: number[] = []
  await page.exposeFunction("cmfResponse", (array: number[]) => {
    const packet = Buffer.from(array)
    const family = packet.readUInt16BE(3),
      cmd = packet.readUInt16BE(9)
    log.push(family * 65536 + cmd)
    const decoder = createDecipheriv("aes-128-cbc", key, iv)
    const plain = Buffer.concat([decoder.update(packet.subarray(11)), decoder.final()])
    let payload = plain.subarray(0, -4)
    expect(plain.readUInt32LE(plain.length - 4)).toBe(crc32(payload))
    if (family === 0xffff && cmd === 0x8006) {
      expect([...payload]).toEqual([0xa5])
      return mode === "silent" ? [] : reply(6, [1, 0, 0, 73])
    }
    if (packet.readUInt16BE(5) > 1) {
      expect(packet.readUInt16BE(7)).toBe(parts.length + 1)
      parts.push(payload)
      if (parts.length < packet.readUInt16BE(5)) return []
      payload = Buffer.concat(parts.splice(0))
    }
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
    if (events) {
      events.pulse = (time, bpm) => {
        const sample = Buffer.alloc(8)
        sample.writeUInt32LE(time)
        sample.writeUInt32LE(bpm, 4)
        return page.evaluate(
          (bytes) => (window as unknown as { cmfReceive(data: number[]): void }).cmfReceive(bytes),
          reply(1, [...sample], 0x53),
        )
      }
      events.battery = (body) =>
        page.evaluate(
          (bytes) => (window as unknown as { cmfReceive(data: number[]): void }).cmfReceive(bytes),
          reply(1, body, 0x5c),
        )
      events.workout = (cmd, body) =>
        page.evaluate(
          (bytes) => (window as unknown as { cmfReceive(data: number[]): void }).cmfReceive(bytes),
          reply(cmd, body, 0xffff),
        )
      events.finder = (...bodies) =>
        page.evaluate(
          (bytes) => (window as unknown as { cmfReceive(data: number[]): void }).cmfReceive(bytes),
          bodies.flatMap((body) => reply(1, body, 0x5b)),
        )
    }
    if (cmd === 0x8049) return mode === "denied" ? reply(0xa061, [0]) : reply(0x49, [0, 1, 2, 3, 4, 5])
    if (cmd === 0x804b) {
      const nonce = Buffer.alloc(16, 4)
      const response = reply(0x4c, [...nonce])
      key = Buffer.from(createHash("sha256").update(nonce).update(key).digest().subarray(0, 16))
      return response
    }
    if (cmd === 0x804d) return reply(4, [1])
    if (cmd === 0x8004 && (mode === "gated" || mode === "standard-gated")) {
      expect(family).toBe(0xffff)
      expect(payload.length).toBe(8)
      const elapsed = payload.readInt32BE() - Date.parse("2026-12-23T14:03:47Z") / 1000
      expect(elapsed).toBeGreaterThanOrEqual(0)
      expect(elapsed).toBeLessThan(90)
      expect(payload.readInt32BE(4)).toBe(3600000)
      return [] // TIME may have no reply.
    }
    if (family === 0x5c) {
      if (id === "D398" && cmd === 2) {
        expect([...payload]).toEqual([0])
        if (mode === "standard-cmf")
          return reply(1, [log.length === d398BatteryTrigger.length ? 96 : 95, 0])
        if (mode !== "early") return []
        // A sample can arrive during the trigger write, before the first fetch.
        const hr = Buffer.alloc(8)
        hr.writeUInt32LE(1750000000)
        hr.writeUInt32LE(73, 4)
        return reply(1, [...hr], 0x53)
      }
      if (standard) {
        expect(cmd).toBe(1)
        expect([...payload]).toEqual([0xa5])
        if (mode === "standard-gated" && log.includes(0xffff8004)) return reply(1, [96, 0])
        return []
      }
      if (mode === "retry" && !log.includes(0xffff8006)) return reply(1, [187, 0])
      if ((mode === "gated" && !log.includes(0xffff8004)) || mode === "late") return []
      expect(cmd).toBe(id === "D399" ? 2 : 1)
      return mode === "silent" ? [] : reply(1, [86, 0])
    }
    if (cmd === 0x90e0 || cmd === 0x90e1) {
      expect(id).toBe("D399")
      expect(family).toBe(0xffff)
      expect([...payload]).toEqual([0])
      const value = Buffer.alloc(20)
      value.set([1, cmd === 0x90e0 ? 1 : 0, 45, 0])
      ;[12, 14, 9, 21].forEach((hour, i) => value.writeUInt32LE(hour * 3600, 4 + i * 4))
      return cmd === 0x90e0 ? reply(0xa0e0, [1, ...value]) : reply(0xa0e1, [...value])
    }
    if (cmd === 0x9078) {
      if (mode === "no-pulse" && log.filter((id) => id === 0xffff9078).length === 1) return []
      expect(id).toBe("D398")
      expect([...payload]).toEqual([0])
      return reply(0xa078, [pulseRequests++ ? 0 : 115, ...Array(18).fill(0)])
    }
    if (cmd === 0x9079) {
      expect([...payload]).toEqual([0])
      const value = Buffer.alloc(9)
      value[0] = 1
      value.writeUInt32LE(1750000000, 1)
      value.writeUInt32LE(121000, 5)
      return reply(0xa079, [...value])
    }
    if (family === 0x9b && cmd === 2 && mode === "no-pulse" && payload[0] === 1) return []
    if (family === 0x9b && cmd === 2) return reply(1, [payload[0], monitoring.get(payload[0]) ?? 1])
    if (family === 0x9b && cmd === 1) {
      expect([...payload]).toEqual([1, 0])
      monitoring.set(payload[0], payload[1])
      return reply(3, [])
    }
    if (cmd === 0x907f) {
      expect(id).toBe("D399")
      expect(family).toBe(0xffff)
      expect([...payload]).toEqual([0])
      return reply(0xa07f, [210, 1, 210, 1, 210, 1, 210, 1, 104, 1, 104, 1])
    }
    if (cmd === 0x9096) {
      expect(id).toBe("D399")
      if (payload.length === 1) {
        expect(payload[0]).toBe(0)
        return reply(0xa096, [1, advancedSleep])
      }
      expect([...payload]).toEqual([1, 1 - advancedSleep])
      advancedSleep = payload[1]
      return reply(0xa096, [1])
    }
    if (cmd === 0x908c) {
      expect(id).toBe("D399")
      if (payload.length === 2) {
        expect([...payload]).toEqual([0, 1])
        const value = Buffer.alloc(10)
        value.set([1, 1])
        value.writeUInt32LE(intervalSeconds, 2)
        return reply(0xa08c, [...value])
      }
      expect([...payload]).toEqual([1, 1, 88, 2, 0, 0, 0, 0, 0, 0])
      intervalSeconds = payload.readUInt32LE(2)
      return reply(0xa08c, [1])
    }
    if (family === 0x62 && cmd === 2) {
      reads++
      return reply(1, [mode === "stale" && reads > 1 ? 1 : wake])
    }
    if (family === 0x62 && cmd === 1) {
      if (mode !== "wrong") wake = payload[0]
      return reply(3, [])
    }
    if (family === 0x99) {
      if (cmd === 2) return reply(1, [quiet])
      quiet = payload[0]
      return reply(3, [])
    }
    if (family === 0xd5) {
      if (cmd === 2) return reply(1, contacts)
      contacts = [...payload]
      return reply(3, [])
    }
    if (cmd === 0x9073) {
      if (payload.length === 1) return reply(0xa073, answers)
      answers = [...payload]
      return reply(0xa073, [])
    }
    if (planner[cmd]) {
      expect(family).toBe(0xffff)
      if (cmd === 0x9092) {
        expect(id).toBe("D399")
        const wanted = wrist.get(payload[1])
        if (wanted) {
          if (payload.length === 2) {
            expect(payload[0]).toBe(0)
            return reply(0xa092, wanted)
          }
          const updated = wanted.slice()
          updated[27] = 0
          expect([...payload]).toEqual(updated)
          wrist.set(payload[1], updated)
          return reply(0xa092, [0])
        }
        if (payload.length === 2) {
          expect([...payload]).toEqual([0, 18])
          return reply(0xa092, planner[cmd])
        }
        expect([...payload]).toEqual([
          1, 18, 0, 5, 0, 2, 0, 0, 0, 18, 1, 1, 0, 0, 0, 0, 0, 18, 2, 4, 0, 0, 0, 0, 0,
        ])
      }
      if (payload.length === 1) {
        expect(payload[0]).toBe(0)
        if (mode === "stale" && reads++ > 0) return reply(cmd + 0x1000, [1, 194, 1])
        return reply(cmd + 0x1000, planner[cmd])
      }
      expect(payload[0]).toBe(1)
      if (mode !== "wrong") planner[cmd] = [...payload]
      return reply(cmd + 0x1000, cmd === 0x90a2 ? [...payload] : [0])
    }
    if (cmd === 0x906b) {
      expect(payload.length).toBe(199)
      expect(payload.includes("Paris")).toBe(true)
      return [...reply(0xa06b, Array(32).fill(1)), ...reply(0xa06b, [])]
    }
    if (family === 0x95) {
      expect([...payload]).toEqual([180, 72, 30, 1])
      return reply(3, [])
    }
    if (family === 0x65) {
      expect(cmd).toBe(1)
      expect(payload.subarray(0, 2)).toEqual(Buffer.from([255, 0]))
      expect(payload.includes("Bonjour") || payload.includes("Test Bluetooth")).toBe(true)
      return reply(3, [])
    }
    if (cmd === 0x905c) {
      expect(payload.length).toBe(131)
      expect(payload.includes("secret")).toBe(false)
      if (payload[0] === 2 && !paused) {
        paused = true
        return [...reply(0xa05c, []), ...reply(1, [1], 0x5b), ...reply(0xa05d, [1, 0])]
      }
      return reply(0xa05c, [])
    }
    if (cmd === 0x8005 && mode === "gated" && !log.includes(0xffff8004)) return []
    if (cmd === 0x8005 && id !== "D399") return reply(5, [1])
    if (cmd === 0x9057 && mode === "standard") {
      const header = Buffer.alloc(8)
      header.writeUInt32LE(Math.floor(Date.now() / 1000) - 120)
      header.writeUInt32LE(88, 4)
      return [...reply(0xa057, [...header]), ...reply(5, [2])]
    }
    if (cmd === 0x9057 && mode === "early") return reply(5, [2])
    if (cmd === 0x9057 || (cmd === 0x8005 && id === "D399")) {
      const ack = id === "D399" ? reply(5, [1]) : reply(0xa057, Array(8).fill(0))
      if (++historyRequests > 2) return [...ack, ...reply(5, [2])]
      const gps = Buffer.alloc(24)
      for (const offset of [0, 12]) {
        gps.writeUInt32LE(1750000001 + offset, offset)
        gps.writeInt32LE(-23456789 + offset, offset + 4)
        gps.writeInt32LE(488640000, offset + 8)
      }
      const hr = Buffer.alloc(24)
      hr.writeUInt32LE(1750000000)
      hr.writeUInt32LE(81, 4)
      hr.writeUInt32LE(1749999999, 8)
      hr.writeUInt32LE(79, 12)
      hr.writeUInt32LE(1749913600, 16)
      hr.writeUInt32LE(65, 20)
      const workout = Buffer.alloc(54)
      workout.writeUInt32LE(1750000000)
      workout.writeUInt16LE(720, 4)
      workout.set([2, 134], 6)
      workout.writeUInt32LE(1750000760, 26)
      workout.writeUInt16LE(42, 32)
      workout.writeUInt32LE(56200, 50)
      const activity = Buffer.alloc(32)
      activity.writeUInt32LE(1750000000)
      activity.writeUInt32LE(1045, 4)
      activity.writeUInt32LE(760, 8)
      if (id === "D399") {
        activity.writeUInt16LE(60, 12)
        activity.writeUInt16LE(123, 14)
        activity.writeUInt16LE(200, 17)
      }
      return [
        ...ack,
        ...(id === "D399" ? reply(0xa0c1, [1, ...Array(33).fill(0)]) : []),
        ...reply(1, [...activity], 0x56),
        ...reply(1, [1], 0x5b),
        ...reply(1, [...hr], 0x53),
        ...reply(1, [...workout], 0x57),
        ...reply(0xa05a, [...gps]),
        ...reply(5, [2]),
      ]
    }
    throw Error("Unexpected command")
  })
  await page.addInitScript(
    ({ model, standard }) => {
      if (standard)
        Object.defineProperty(navigator, "wakeLock", {
          value: {
            request: async () => {
              document.body.dataset.screen = "locked"
              return {
                release: async () => {
                  document.body.dataset.screen = "released"
                },
              }
            },
          },
        })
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
      function cmfReceive(data: number[]) {
        rx.value = new DataView(Uint8Array.from(data).buffer)
        rx.dispatchEvent(new Event("characteristicvaluechanged"))
      }
      Object.assign(window, { cmfReceive })
      const tx = {
        properties: { write: true },
        writeValueWithResponse: async (data: Uint8Array) => {
          const result = await (
            window as unknown as { cmfResponse: (d: number[]) => Promise<number[]> }
          ).cmfResponse([...data])
          if (!result.length) return
          cmfReceive(result)
          if (model === "D399" && new DataView(data.buffer, data.byteOffset).getUint16(9) === 0x8005)
            await new Promise((r) => setTimeout(r, 50))
        },
      }
      // Model a notifiable Bluetooth battery service stuck at 100%.
      const standardLevel = new DataView(Uint8Array.of(100).buffer)
      const bluetoothBattery = Object.assign(new EventTarget(), {
        properties: { read: true, notify: true },
        value: standardLevel,
        startNotifications: async () => {},
        readValue: async () => standardLevel,
      })
      window.addEventListener("mock-battery", () =>
        bluetoothBattery.dispatchEvent(new Event("characteristicvaluechanged")),
      )
      const server = {
        connected: true,
        disconnect() {},
        getPrimaryServices: standard
          ? async () => [
              { uuid: "0000fff0-0000-1000-8000-00805f9b34fb" },
              { uuid: "0000180f-0000-1000-8000-00805f9b34fb" },
            ]
          : undefined,
        getPrimaryService: async (service: number) => {
          if (standard && service === 0x180f) return { getCharacteristic: async () => bluetoothBattery }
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
    },
    { model: id, standard },
  )
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto("/#model")
  await page.getByText("Montres CMF", { exact: true }).click()
  await page.getByRole("button", { name: id, exact: false }).click()
  if (standard) await page.getByRole("button", { name: "Accéder au pouls CMF" }).click()
  else await page.getByText("Réglages CMF").click()
  if (id === "D398") await page.getByText("Utiliser une clé existante").click()
  const input = page.getByLabel("Clé CMF")
  await input.fill("no")
  await page.getByText("Ouvrir la session CMF").click()
  await expect(page.getByText("La clé d’association doit contenir", { exact: false })).toBeVisible()
  expect(log).toEqual([])
  await expect(page.locator("body")).not.toHaveAttribute("data-listen", "1")
  if (id === "D398" && !(await input.isVisible()))
    await page.getByText("Utiliser une clé existante").click()
  await input.fill(example.toString("hex"))
  await page.getByText("Ouvrir la session CMF").click()
  page.on("dialog", (dialog) => dialog.accept())
  return log
}
async function section(page: Page, name: string) {
  const button = page
    .getByRole("group", { name: "Commandes de la montre" })
    .getByRole("button", { name, exact: true })
  await button.click()
  await expect(button).toHaveAttribute("aria-pressed", "true")
}
for (const model of ["D398", "D395", "D399"]) {
  test("private session is opt-in, readback and history are scoped to " + model, async ({ page }) => {
    const commands = await connect(page, "ready", model)
    await expect(page.getByText(/Batterie CMF · 86/)).toBeVisible()
    await expect(page.getByText("86%", { exact: true })).toBeVisible()
    await expect(page.getByText("Retrouver cet appareil", { exact: true })).toHaveCount(1)
    await expect(page.getByText("Notification de test")).toHaveCount(1)
    expect(commands).toEqual([
      0xffff8049,
      0xffff804b,
      0xffff804d,
      model === "D399" ? 0x5c0002 : 0x5c0001,
    ])
    await page.getByText("Lire sur la montre").click()
    await page.getByRole("checkbox", { name: "Lever du poignet" }).check()
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click()
    await expect(page.getByText(/Valeur vérifiée sur la montre/)).toBeVisible()
    expect(commands.slice(4)).toEqual([0x620002, 0x620002, 0x620001, 0x620002])
    if (model === "D398") {
      await page.getByRole("button", { name: /Santé CMF/ }).click()
      await expect(page.getByRole("button", { name: "Santé", exact: true })).toHaveAttribute(
        "aria-pressed",
        "true",
      )
    } else await section(page, "Santé")
    const workout = page.getByText("Pouls en séance · Expérimental")
    if (model === "D398") {
      await workout.click()
      expect(commands).not.toContain(0xffff9078)
      const read = page.getByRole("button", { name: "Lire le pouls de la séance" })
      await read.click()
      await expect(page.getByText("115 bpm")).toBeVisible()
      await expect(page.getByText(/^Reçu le /)).toBeVisible()
      await read.click()
      await expect(page.getByText(/Pas encore de mesure/)).toBeVisible()
      await expect(page.getByText("115 bpm")).toHaveCount(0)
      expect(commands.slice(8)).toEqual([0xffff9078, 0xffff9078])
    } else await expect(workout).toHaveCount(0)
    if (model !== "D395") {
      await page.getByText("Lire le score d’activité").click()
      await expect(page.getByText("121 points")).toBeVisible()
    }
    await page.getByText("Lire mon historique").click()
    await expect(page.getByText("Dernier pouls de l’historique")).toBeVisible()
    await expect(page.getByText("81 bpm")).toBeVisible()
    await expect(page.getByText(/^Mesuré le /).locator("time")).toHaveAttribute(
      "datetime",
      new Date(1750000000000).toISOString(),
    )
    await expect(page.getByText(/Fréquence cardiaque · 80 bpm/)).toBeVisible()
    await expect(page.getByText(/1045 pas/)).toBeVisible()
    if (model === "D399") {
      await expect(page.getByText(/60 kcal actives · 200 kcal au total/)).toBeVisible()
      await expect(page.getByText(/Programme du coach · 0 élément/)).toBeVisible()
      expect(commands).not.toContain(0xffff9057)
    } else if (model === "D398") expect(commands.slice(-3)).toEqual(d398History)
    else expect(commands.slice(-2)).toEqual([0xffff8005, 0xffff9057])
    await page.getByText(/12 min 0 s/).click()
    await expect(page.getByText("Score d’activité · 56")).toBeVisible()
    expect(await page.evaluate(() => document.body.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
    await page.getByText("Fermer la session", { exact: true }).click()
    await expect(page.getByLabel("Clé CMF")).toHaveValue("")
    await expect(page.getByText("86%", { exact: true })).toHaveCount(0)
    await expect(page.locator("body")).toHaveAttribute("data-listen", "0")
    await expect(page.getByText(/81 bpm/)).toHaveCount(0)
    expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
      example.toString("hex"),
    )
  })
}
test("GPS changes preserve health data without reusing coordinates or requesting a transfer", async ({
  page,
}) => {
  const commands = await connect(page)
  await section(page, "Santé")
  const gps = page.getByRole("checkbox", { name: /Inclure les tracés GPS/ })
  const read = page.getByText("Lire mon historique")
  const pulse = page.getByText("81 bpm")
  const exportRoute = page.getByRole("button", { name: /Exporter le GPX/ })
  async function showWorkout() {
    await expect(read).toBeEnabled()
    const summary = page.locator("summary").filter({ hasText: /12 min 0 s/ })
    if (!(await summary.evaluate((node) => (node.parentElement as HTMLDetailsElement).open)))
      await summary.click()
    await expect(page.getByText("Score d’activité · 56")).toBeVisible()
  }
  await read.click()
  await showWorkout()
  await gps.check()
  await expect(pulse).toBeVisible()
  await expect(page.getByText("Score d’activité · 56")).toBeVisible()
  await expect(exportRoute).toHaveCount(0)
  expect(commands.slice(4)).toEqual(d398History)
  await read.click()
  await showWorkout()
  await expect(exportRoute).toBeVisible()
  await expect(page.getByRole("img", { name: "Tracé de la séance" })).toBeVisible()
  await gps.uncheck()
  await expect(page.getByRole("img", { name: "Tracé de la séance" })).toHaveCount(0)
  await expect(exportRoute).toHaveCount(0)
  await gps.check()
  await expect(exportRoute).toHaveCount(0)
  await expect(pulse).toBeVisible()
  await expect(page.getByText("Score d’activité · 56")).toBeVisible()
  expect(commands.slice(4)).toEqual([...d398History, ...d398History])
  await read.click()
  await expect(page.getByText(/Aucun nouveau relevé/)).toBeVisible()
  await expect(pulse).toBeVisible()
  await showWorkout()
  await expect(exportRoute).toHaveCount(0)
  await expect(page.getByRole("img", { name: "Tracé de la séance" })).toHaveCount(0)
  expect(commands.slice(4)).toEqual([...d398History, ...d398History, ...d398History])
})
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
const startup = [0xffff8049, 0xffff804b, 0xffff804d, 0x5c0001, 0xffff8006]
test.describe("D398 startup after successful authentication", () => {
  test.use({ timezoneId: "Europe/Paris" })
  test("a missing battery never sends a clock and refuses a future time without disconnecting", async ({
    page,
  }) => {
    await page.clock.install()
    const log = await connect(page, "silent")
    const compare = page.getByRole("button", { name: "Comparer les heures" })
    await expect(compare).toBeVisible({ timeout: 11000 })
    await page.clock.setSystemTime(new Date("2026-12-23T14:03:47Z"))
    await compare.click()
    const field = page.getByLabel("Heure de la montre au même instant")
    await field.fill("151000")
    await page.getByRole("checkbox").check()
    await page.getByText("Synchroniser l’heure").click()
    await expect(page.getByText(/montre est en avance/)).toBeVisible()
    await expect(page.locator("body")).toHaveAttribute("data-listen", "1")
    await field.fill("150300")
    await expect(page.getByRole("checkbox")).not.toBeChecked()
    await page.getByRole("checkbox").check()
    await page.clock.fastForward(92000)
    await page.getByText("Synchroniser l’heure").click()
    await expect(page.getByText(/Contrôle expiré/)).toBeVisible()
    await page.getByText("Annuler la comparaison").click()
    await expect(page.getByText("Réessayer la lecture")).toBeVisible()
    expect(log).toEqual(startup)
  })
  test("a same-minute check unblocks a time-gated watch before an explicit history request", async ({
    page,
  }) => {
    await page.clock.install()
    const log = await connect(page, "gated")
    await expect(page.getByText(/montre a transmis sa version/)).toBeVisible({ timeout: 11000 })
    await expect(page.getByText(/Batterie CMF/)).toHaveCount(0)
    await page.clock.setSystemTime(new Date("2026-12-23T14:03:47Z"))
    await page.getByRole("button", { name: "Comparer les heures" }).click()
    await page.getByLabel("Heure de la montre au même instant").fill("150300")
    await page.getByRole("checkbox").check()
    expect(log).toEqual(startup)
    await page.getByText("Synchroniser l’heure").click()
    await expect(page.getByText(/Batterie CMF · 86/)).toBeVisible({ timeout: 9000 })
    expect(log).toEqual([...startup, 0xffff8004, 0xffff8006, 0x5c0001])
    await expect(page.getByRole("button", { name: "Comparer les heures" })).toHaveCount(0)
    await section(page, "Santé")
    await expect(page.getByText("Lire mon historique")).toBeVisible()
    expect(log).not.toContain(0xffff8005)
    expect(log).not.toContain(0x5c0002)
    await page.getByText("Lire mon historique").click()
    await expect(page.getByText("81 bpm")).toBeVisible()
    await expect(page.getByText(/1045 pas/)).toBeVisible()
    expect(log.slice(-3)).toEqual(d398History)
  })
  test("D398 partial access can recheck without TIME and accept a private report after explicit sync", async ({
    page,
  }) => {
    await page.clock.install()
    const log = await connect(page, "standard-gated")
    const retry = page.getByRole("button", { name: "Réessayer la lecture de la batterie" })
    await retry.click({ timeout: 11000 })
    await expect(page.getByText(/montre a transmis sa version/)).toBeVisible({ timeout: 9000 })
    const probes = [0x5c0002, 0x5c0001]
    expect(log).toEqual([...d398WithBluetoothBattery, ...probes])
    await expect(page.getByText("100%", { exact: true })).toHaveCount(0)
    await page.clock.setSystemTime(new Date("2026-12-23T14:03:47Z"))
    await page.getByText("Vérifier l’heure de la montre").click()
    await page.getByRole("button", { name: "Comparer les heures" }).click()
    await page.getByLabel("Heure de la montre au même instant").fill("150300")
    await page.getByText(/J’ai vérifié la date/).click()
    await page.getByText("Synchroniser l’heure").click()
    await expect(page.getByText("96%", { exact: true })).toBeVisible({ timeout: 9500 })
    await expect(page.getByText("Session CMF ouverte", { exact: true })).toBeVisible()
    await expect(retry).toHaveCount(0)
    expect(log).toEqual([...d398WithBluetoothBattery, ...probes, 0xffff8004, 0xffff8006, ...probes])
  })
  test("D398 keeps a pulse sent before 8005 and accepts a terminal 0005/02 without A057", async ({
    page,
  }) => {
    const log = await connect(page, "early")
    await expect(page.getByText(/Batterie CMF · 86/)).toBeVisible()
    await expect(page.getByText(/Dernier pouls de l’historique/)).toHaveCount(0)
    expect(log).not.toContain(0x5c0002)
    await page.getByRole("button", { name: "Synchroniser mes mesures" }).click()
    await expect(page.getByText("Dernier pouls de l’historique")).toBeVisible({ timeout: 10000 })
    await expect(page.getByText("73 bpm", { exact: true })).toBeVisible()
    await expect(page.getByText(/^Mesuré le /).locator("time")).toHaveAttribute(
      "datetime",
      new Date(1750000000000).toISOString(),
    )
    await expect(page.getByText("86 bpm", { exact: true })).toHaveCount(0)
    await expect(page.getByRole("button", { name: "Synchroniser mes mesures" })).toBeEnabled()
    expect(log.slice(4)).toEqual(d398History)
  })
  test("an authenticated D398 can sync history before a battery report, with no settings access", async ({
    page,
  }) => {
    const events: WatchEvents = {}
    const log = await connect(page, "late", "D398", events)
    const sync = page.getByRole("button", { name: "Synchroniser mes mesures" })
    await expect(sync).toBeVisible({ timeout: 11000 })
    await expect(page.getByText("Lire sur la montre")).toHaveCount(0)
    await armFinder(page)
    await events.finder!([1])
    await expect(page.getByText("Sonnerie en cours")).toBeVisible()
    await page.getByRole("button", { name: "Arrêter et désactiver la sonnerie" }).click()
    await sync.click()
    await expect(page.getByText("81 bpm")).toBeVisible()
    await expect(page.getByText(/1045 pas/)).toBeVisible()
    expect(log).toEqual([...startup, ...d398History])
    await events.battery!([65, 0])
    await expect(page.getByText(/Batterie CMF · 65/)).toBeVisible()
    await expect(page.getByText("81 bpm")).toBeVisible()
    await expect(page.getByText("Lire sur la montre")).toBeVisible()
    await page.getByText("Fermer la session").click()
    await expect(page.getByText("81 bpm")).toHaveCount(0)
  })
  test("invalid startup battery can be retried without an extra authentication or time change", async ({
    page,
  }) => {
    const log = await connect(page, "retry")
    await page.getByRole("button", { name: "Réessayer la lecture de la batterie" }).click()
    await expect(page.getByText(/Batterie CMF · 86/)).toBeVisible()
    expect(log).toEqual([...startup, 0x5c0001])
  })
  test("a watch that withholds history cannot silently set the time or mix data across transfers", async ({
    page,
  }) => {
    const log = await connect(page, "gated")
    await page.getByRole("button", { name: "Synchroniser mes mesures" }).click({ timeout: 11000 })
    await expect(page.getByText(/montre n’a pas confirmé le transfert/)).toBeVisible({ timeout: 9000 })
    await expect(page.locator("body")).toHaveAttribute("data-listen", "0")
    expect(log).toEqual([...startup, 0x5c0002, 0xffff8005])
  })
  test("late battery reports can finish startup while the comparison is open", async ({ page }) => {
    const events: WatchEvents = {}
    const log = await connect(page, "late", "D398", events)
    await page.getByRole("button", { name: "Comparer les heures" }).click({ timeout: 11000 })
    await events.battery!([187, 0])
    await events.battery!([90, 2])
    await expect(page.getByText(/Batterie CMF/)).toHaveCount(0)
    await events.battery!([91, 1])
    await expect(page.getByText(/Batterie CMF · 91 % · en charge/)).toBeVisible()
    await expect(page.getByText("Synchroniser l’heure")).toHaveCount(0)
    expect(log).toEqual(startup)
  })
})
test("D398 prefers a CMF report over a conflicting Bluetooth battery even after a new BLE notification", async ({
  page,
}) => {
  const log = await connect(page, "standard-cmf")
  await expect(page.getByText(/Batterie CMF · 96 %/)).toBeVisible()
  await expect(page.getByText("96%", { exact: true })).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event("mock-battery")))
  await section(page, "Montre")
  await expect(page.getByText("96%", { exact: true })).toBeVisible()
  await expect(page.getByText("100%", { exact: true })).toHaveCount(0)
  expect(log).toEqual(d398BatteryTrigger)
  await page.getByRole("button", { name: "Actualiser la montre" }).click()
  await expect(page.getByText("95%", { exact: true })).toBeVisible()
  expect(log).toEqual([...d398BatteryTrigger, 0x5c0002])
  await page.getByText("Réglages CMF", { exact: true }).click()
  await expect(page.locator("body")).not.toHaveAttribute("data-listen", "1")
  await expect(page.getByText("95%", { exact: true })).toHaveCount(0)
})

test("D398 updates from late CMF reports, ignores invalid data and accepts zero charge", async ({
  page,
}) => {
  const events: WatchEvents = {}
  const log = await connect(page, "standard", "D398", events)
  await expect(page.getByRole("button", { name: "Synchroniser mes mesures" })).toBeEnabled({
    timeout: 11000,
  })
  await expect(page.getByText(/Batterie non confirmée/).first()).toBeVisible()
  await events.battery!([63, 0])
  await expect(page.getByText(/Batterie CMF · 63 %/)).toBeVisible()
  await expect(page.getByText("63%", { exact: true })).toBeVisible()
  await section(page, "Montre")
  await armFinder(page)
  for (const body of [[101, 0], [12, 2], [77], [74, 0, 1]]) await events.battery!(body)
  // The next valid notification is a barrier for the queued invalid frames above.
  await events.finder!([1])
  await expect(page.getByText("Sonnerie en cours")).toBeVisible()
  await expect(page.getByText("63%", { exact: true })).toBeVisible()
  await events.finder!([0])
  await events.battery!([56, 1])
  await expect(page.getByText(/Batterie CMF · 56 % · en charge/)).toBeVisible()
  await expect(page.getByText("56%", { exact: true })).toBeVisible()
  await events.battery!([0, 0])
  await expect(page.getByText("0%", { exact: true })).toBeVisible()
  expect(log).toEqual(d398WithBluetoothBattery)
})

test("D398 shows no unconfirmed 100% and keeps the finder and health controls available", async ({
  page,
}) => {
  const events: WatchEvents = {}
  const log = await connect(page, "standard", "D398", events)
  await expect(page.getByRole("button", { name: "Synchroniser mes mesures" })).toBeEnabled({
    timeout: 11000,
  })
  await expect(page.getByText(/Batterie non confirmée/).first()).toBeVisible()
  await expect(page.getByText("100%", { exact: true })).toHaveCount(0)
  await expect(page.getByText("Bluetooth · Accès partiel")).toBeVisible()
  await expect(page.getByText(/Firmware 1.0.0.73/)).toBeVisible()
  await expect(page.getByText("En direct", { exact: true })).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Accéder au pouls CMF" })).toHaveCount(0)
  if (await page.getByRole("group", { name: "Commandes de la montre" }).isVisible())
    await section(page, "Montre")
  await expect(page.getByRole("button", { name: "Activer la sonnerie depuis la montre" })).toBeEnabled()
  expect(log).toEqual(d398WithBluetoothBattery)
  await page.getByRole("button", { name: "Synchroniser mes mesures" }).click()
  await expect(page.getByText("Aucun nouveau relevé")).toBeVisible()
  await expect(page.getByText("Tendances sur 7 ou 30 jours")).toHaveCount(0)
  await expect(page.getByText(/88 bpm/)).toHaveCount(0)
  await expect(page.locator("body")).toHaveAttribute("data-screen", "released")
  await page.getByText("Détails du transfert").click()
  await expect(page.getByText(/A057 · 8 octets/)).toBeVisible()
  await page.getByLabel("Pouls affiché sur la montre à cet instant").fill("88")
  await page.getByText("Comparer localement").click()
  await expect(page.getByText(/deux valeurs coïncident/)).toBeVisible()
  await expect(page.getByText(/88 bpm/)).toHaveCount(0)
  await page.getByRole("button", { name: "Écouter le pouls CMF" }).click()
  await events.pulse!(await page.evaluate(() => Math.floor(Date.now() / 1000)), 72)
  await expect(page.getByText("72 bpm")).toBeVisible()
  await expect(page.getByText("Aucun nouveau relevé")).toHaveCount(0)
  expect(log).toEqual([...d398WithBluetoothBattery, ...d398History])
})
test("D398 listens for a new timestamped pulse only on request, without initiating a transfer", async ({
  page,
}) => {
  const events: WatchEvents = {}
  const log = await connect(page, "standard", "D398", events)
  const listen = page.getByRole("button", { name: "Écouter le pouls CMF" })
  await expect(listen).toBeVisible({ timeout: 11000 })
  const send = async (delta: number, bpm: number) =>
    events.pulse!((await page.evaluate(() => Math.floor(Date.now() / 1000))) + delta, bpm)
  await send(0, 81)
  await expect(page.getByText("81 bpm")).toHaveCount(0)
  await listen.click()
  await expect(page.getByText(/Écoute active pendant/)).toBeVisible()
  await send(-1800, 82)
  await send(1800, 83)
  await send(0, 500)
  await send(0, 79)
  await expect(page.getByText("79 bpm")).toBeVisible()
  await expect(page.getByText(/8[123] bpm/)).toHaveCount(0)
  await expect(page.getByText("En direct", { exact: true })).toHaveCount(0)
  await listen.click()
  await page.getByText("Arrêter l’écoute du pouls").click()
  await send(0, 75)
  await expect(page.getByText("75 bpm")).toHaveCount(0)
  await expect(page.getByText("79 bpm")).toBeVisible()
  await page.getByRole("button", { name: "Fermer la session" }).click()
  await expect(page.getByText("79 bpm")).toHaveCount(0)
  expect(log).toEqual(d398WithBluetoothBattery)
})
test("access denied closes the session without data queries", async ({ page }) => {
  const log = await connect(page, "denied")
  await expect(page.getByText(/Échange CMF non validé/)).toBeVisible()
  await expect(page.locator("body")).toHaveAttribute("data-listen", "0")
  expect(log).toEqual([0xffff8049])
})

async function armFinder(page: Page) {
  await page.getByRole("button", { name: "Activer la sonnerie depuis la montre", exact: true }).click()
  await expect(page.getByText(/Sur la montre, lancez la recherche/)).toBeVisible()
}

for (const model of ["D395", "D399"]) {
  test(
    model + " finder ignores malformed events, repeated starts and requests without consent",
    async ({ page }) => {
      const events: WatchEvents = {}
      const log = await connect(page, "ready", model, events)
      await expect(page.getByText("Retrouver cet appareil", { exact: true })).toBeVisible()
      const send = events.finder!
      const ringing = page.getByText("Sonnerie en cours")
      await send([1])
      await armFinder(page)
      await send([], [2], [1, 0], [1, 1])
      await expect(ringing).toHaveCount(0)
      await send([1], [1])
      await expect(ringing).toBeVisible()
      await send([0], [1])
      await expect(page.getByText(/Sur la montre, lancez la recherche/)).toBeVisible()
      const stop = page.getByRole("button", { name: "Arrêter et désactiver la sonnerie" })
      await stop.click()
      await armFinder(page)
      await send([1])
      await expect(ringing).toBeVisible()
      await stop.click()
      await send([0], [1])
      await expect(ringing).toHaveCount(0)
      expect(log.slice(4)).toEqual([])
    },
  )
}

test("D398 distinguishes local listening from watch requests, including a late first request", async ({
  page,
}) => {
  await page.clock.install()
  const events: WatchEvents = {}
  const log = await connect(page, "ready", "D398", events)
  await armFinder(page)
  const send = events.finder!
  const waiting = page.getByText(/Aucune demande de sonnerie reçue/)
  const received = page.getByText(/Demande reçue\. Sur la montre/)
  const ringing = page.getByText("Sonnerie en cours")
  await send([0], [1, 0], [2])
  await expect(page.getByText(/En attente d’une demande/)).toBeVisible()
  await page.clock.fastForward(16000)
  await expect(waiting).toBeVisible()
  await expect(ringing).toHaveCount(0)
  await send([1])
  await expect(ringing).toBeVisible()
  await send([0], [1])
  await expect(received).toBeVisible()
  await page.clock.fastForward(16000)
  await expect(received).toBeVisible()
  await send([1])
  await expect(ringing).toBeVisible()
  await page.getByRole("button", { name: "Arrêter et désactiver la sonnerie" }).click()
  await armFinder(page)
  await expect(received).toHaveCount(0)
  await page.getByRole("button", { name: "Arrêter et désactiver la sonnerie" }).click()
  await page.clock.fastForward(16000)
  await expect(waiting).toHaveCount(0)
  expect(log.slice(4)).toEqual([])
})

test("hiding the page disarms the finder and closes its audio output", async ({ page }) => {
  await page.addInitScript(() => {
    class ObservedAudio extends AudioContext {
      async close() {
        await super.close()
        document.body.dataset.finderAudio = this.state
      }
    }
    Object.assign(window, { AudioContext: ObservedAudio })
  })
  const events: WatchEvents = {}
  await connect(page, "ready", "D398", events)
  await armFinder(page)
  await events.finder!([1])
  await expect(page.getByText("Sonnerie en cours")).toBeVisible()
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { value: true })
    document.dispatchEvent(new Event("visibilitychange"))
  })
  await expect(page.locator("body")).toHaveAttribute("data-finder-audio", "closed")
  await expect(page.getByText("Sonnerie en cours")).toHaveCount(0)
  await expect(page.locator("body")).toHaveAttribute("data-listen", "0")
})

test("D398 finder stays independent of history and stops after four seconds", async ({ page }) => {
  const log = await connect(page)
  await armFinder(page)
  await section(page, "Santé")
  await page.getByText("Lire mon historique").click()
  await expect(page.getByText("Sonnerie en cours")).toBeVisible()
  await expect(page.getByText("81 bpm")).toBeVisible()
  await expect(page.getByText(/Sur la montre, lancez la recherche/)).toBeVisible({ timeout: 7000 })
  expect(log.slice(4)).toEqual(d398History)
  await page.getByText("Fermer la session", { exact: true }).click()
  await expect(page.getByText(/Sur la montre, lancez la recherche/)).toHaveCount(0)
})

test("local media uses a generic track number and releases the channel", async ({ page }) => {
  const log = await connect(page)
  await armFinder(page)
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
  await expect(page.getByText("Sonnerie en cours")).toBeVisible()
  await page.getByRole("button", { name: "Arrêter et désactiver la sonnerie" }).click()
  await page.getByText("Quitter le lecteur").click()
  await expect(page.locator("audio")).toHaveCount(0)
  await page.getByText("Lire sur la montre").click()
  await expect(page.getByRole("checkbox", { name: "Lever du poignet" })).toBeVisible()
})

test("owner edits are verified and scoped to the open watch panel", async ({ page }) => {
  const log = await connect(page)
  await page.getByLabel("Réglage à lire").selectOption("dnd")
  await page.getByText("Lire sur la montre").click()
  await page.getByRole("checkbox", { name: "Ne pas déranger" }).check()
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click()
  await expect(page.getByText(/Valeur vérifiée sur la montre/)).toBeVisible()
  await section(page, "Outils")
  await page.getByText("Contacts favoris").click()
  await page.getByText("Lire les contacts").click()
  await page.getByText("Ajouter un contact").click()
  await page.locator("input[name=name]").fill("Élise")
  await page.locator("input[name=phone]").fill("+33 1234")
  await page.getByText("Ajouter à la montre").click()
  await expect(page.getByText("Élise", { exact: true })).toBeVisible()
  await page.getByText("Contacts favoris", { exact: true }).click()
  await expect(page.getByText("Élise", { exact: true })).toHaveCount(0)
  await page.getByText("Réponses rapides").click()
  await page.getByText("Lire les réponses").click()
  await page.getByLabel("Réponse 1", { exact: true }).fill("À bientôt")
  await page.getByText("Enregistrer la réponse 1").click()
  await expect(page.getByText(/Réponses rapides · liste vérifiée/)).toBeVisible()
  await section(page, "Écran")
  await page.getByText("Lire les widgets").click()
  await expect(page.getByText("Écran 2", { exact: true })).toBeVisible()
  await section(page, "Outils")
  await page.getByText("Profil d’activité").click()
  for (const [name, n] of [
    ["height", "180"],
    ["weight", "72"],
    ["age", "30"],
  ])
    await page.locator("input[name=" + name + "]").fill(n)
  await page.getByLabel("Sexe du profil").selectOption("1")
  await page.getByText("Remplacer le profil").click()
  await page.getByText("Message sur la montre", { exact: true }).click()
  await page.getByLabel("Texte du message").fill("Bonjour")
  await page.getByText("Envoyer à la montre", { exact: true }).click()
  await expect.poll(() => log.slice(-2)).toEqual([0x950001, 0x650001])
  expect(log.slice(4, 12)).toEqual([
    0x990002, 0x990002, 0x990001, 0x990002, 0xd50002, 0xd50002, 0xd50001, 0xd50002,
  ])
  expect(await page.evaluate(() => document.body.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toMatch(
    /Élise|bientôt|Bonjour/,
  )
})
test("weather is opt-in and previewed before a multipart transfer", async ({ page }) => {
  const log = await connect(page)
  const urls: string[] = []
  await page.route("https://*.open-meteo.com/**", (route) => {
    urls.push(route.request().url())
    const t = Math.floor(Date.now() / 1000),
      start = t - (t % 86400),
      days = Array.from({ length: 7 }, (_, i) => start + i * 86400)
    return route.fulfill({
      json:
        urls.length === 1
          ? {
              results: [
                {
                  name: "Paris",
                  country: "France",
                  timezone: "UTC",
                  latitude: 48.85121,
                  longitude: 2.3567,
                },
              ],
            }
          : {
              current_units: { temperature_2m: "°C" },
              daily_units: { temperature_2m_max: "°C" },
              hourly_units: { temperature_2m: "°C" },
              current: { temperature_2m: 18, relative_humidity_2m: 50, weather_code: 0, time: t },
              daily: {
                time: days,
                temperature_2m_max: days.map(() => 20),
                temperature_2m_min: days.map(() => 9),
                weather_code: days.map(() => 1),
                sunrise: days.map((d) => d + 21600),
                sunset: days.map((d) => d + 64800),
              },
              hourly: {
                time: Array.from({ length: 48 }, (_, i) => start + i * 3600),
                weather_code: Array(48).fill(1),
                temperature_2m: Array(48).fill(15),
              },
            },
    })
  })
  await section(page, "Outils")
  await page.getByText("Météo · 7 jours").click()
  await page.getByLabel("Ville météo").fill("Paris")
  expect(urls).toEqual([])
  await page.getByText("Rechercher la ville").click()
  await page.getByText("Paris · France").click()
  await expect(page.getByText("Paris · 18 °C")).toBeVisible()
  expect(urls).toHaveLength(2)
  expect(urls[1]).toContain("latitude=48.85&longitude=2.36&")
  expect(urls.join("")).not.toContain(example.toString("hex"))
  expect(log).not.toContain(0xffff906b)
  await page.getByText("Envoyer la météo à la montre").click()
  await expect(page.getByText(/Accusé de réception reçu/)).toBeVisible()
  expect(log.slice(-2)).toEqual([0xffff906b, 0xffff906b])
})
test("planner reads, edits and verifies five watch records with a mobile layout", async ({ page }) => {
  const log = await connect(page)
  const open = async (name: string) => {
    await page
      .locator("summary")
      .filter({ hasText: new RegExp("^" + name + "$") })
      .click()
    await page.getByText("Lire · " + name, { exact: true }).click()
  }
  await section(page, "Outils")
  await open("Horloge mondiale")
  await page.getByLabel("Ville à ajouter").selectOption("7")
  await page.getByText("Ajouter la ville").click()
  await expect(page.getByRole("button", { name: "Retirer Amsterdam" })).toBeVisible()
  expect(log.slice(-4)).toEqual(Array(4).fill(0xffff906f))
  await open("Rappels")
  await page.getByText("Créer un rappel").click()
  await page.getByLabel("Titre du rappel").fill("École")
  await page.getByLabel("Date et heure locales").fill("2035-09-02T08:30")
  await page.getByLabel("Répétition", { exact: true }).selectOption("5")
  await page.getByLabel("Lun", { exact: true }).check()
  await page.getByText("Enregistrer le rappel").click()
  await expect(page.locator("summary").filter({ hasText: "École" })).toBeVisible()
  await page.locator("summary").filter({ hasText: "École" }).click()
  await page.getByText("Supprimer le rappel").click()
  await expect(page.getByText(/Rappels · modification vérifiée/)).toBeVisible()
  await expect(page.getByText("École")).toHaveCount(0)
  await section(page, "Santé")
  await open("Suivi du cycle")
  await page.getByLabel("Prévisions de la montre").check()
  await page.getByText("Enregistrer le suivi").click()
  await expect(page.getByLabel("Prévisions de la montre")).toBeChecked()
  await page.locator("summary").filter({ hasText: "Suivi du cycle" }).click()
  await expect(page.getByLabel("Prévisions de la montre")).toHaveCount(0)
  await open("Objectif de sommeil")
  await page.getByLabel("Durée en minutes", { exact: true }).fill("495")
  await page.getByText("Enregistrer l’objectif de sommeil").click()
  await expect(page.getByText(/Objectif de sommeil · modification vérifiée/)).toBeVisible()
  await expect(page.getByLabel("Durée en minutes", { exact: true })).toHaveValue("495")
  await section(page, "Écran")
  await page.getByText("Lire les widgets").click()
  await page.getByText("Placer en tête").click()
  await expect(page.getByText(/Widgets · modification vérifiée/)).toBeVisible()
  await page.getByText("Modifier les widgets").first().click()
  await page.getByLabel("Écran 1 · Widget 1").selectOption("37")
  await page.getByText("Remplacer le widget 1").first().click()
  await expect(
    page
      .locator("span")
      .filter({ hasText: /^Stress$/ })
      .first(),
  ).toBeVisible()
  expect(await page.evaluate(() => document.body.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
    "École",
  )
})
for (const mode of ["stale", "wrong"] as const)
  test("planner refuses " + mode + " watch snapshots", async ({ page }) => {
    const log = await connect(page, mode)
    await section(page, "Santé")
    await page.locator("summary").filter({ hasText: "Objectif de sommeil" }).click()
    await page.getByText("Lire · Objectif de sommeil").click()
    await page.getByLabel("Durée en minutes", { exact: true }).fill("500")
    await page.getByText("Enregistrer l’objectif de sommeil").click()
    await expect(
      page.getByText(mode === "stale" ? /La montre a changé/ : /Valeur relue différente/),
    ).toBeVisible()
    expect(log.filter((c) => c === 0xffff9074)).toHaveLength(mode === "stale" ? 2 : 4)
  })
test("a chosen contact and a weight in pounds are previewed locally", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "contacts", {
      value: { select: async () => [{ name: ["Ana"], tel: ["+33 1234", "+33 2345"] }] },
    }),
  )
  const log = await connect(page)
  await section(page, "Outils")
  await page.getByText("Contacts favoris").click()
  await page.getByText("Lire les contacts").click()
  await page.getByText("Ajouter un contact").click()
  await page.getByText("Choisir un contact du téléphone").click()
  await expect(page.locator("input[name=phone]")).toHaveValue("")
  await page.getByRole("button", { name: "+332345" }).click()
  await expect(page.locator("input[name=phone]")).toHaveValue("+332345")
  expect(log).not.toContain(0xd50001)
  await page.getByText("Ajouter à la montre").click()
  await expect(page.getByText("Ana", { exact: true })).toBeVisible()
  await page.getByText("Profil d’activité").click()
  await page.getByLabel("Taille en cm").fill("180")
  await page.getByLabel("Poids en kg").fill("60")
  await page.getByLabel("Unité de poids").selectOption("lb")
  await expect(page.getByLabel("Poids en lb")).toHaveValue("")
  await page.getByLabel("Poids en lb").fill("159")
  await page.getByLabel("Âge en années").fill("30")
  await page.getByLabel("Sexe du profil").selectOption("1")
  await page.getByText("Remplacer le profil").click()
  await expect.poll(() => log.at(-1)).toBe(0x950001)
  await expect(page.getByLabel("Poids en lb")).toHaveValue("")
})
test("D399 verifies a cross-midnight schedule and a separate quick gesture flag", async ({ page }) => {
  const log = await connect(page, "ready", "D399")
  await page.locator("summary").filter({ hasText: "Ne pas déranger · Horaires" }).click()
  await page.getByText("Lire · Ne pas déranger · Horaires").click()
  await page.getByLabel("Mode silencieux de la montre").selectOption("scheduled")
  await page.locator('input[name="end"]').fill("06:45")
  await page.getByText("Enregistrer le mode silencieux").click()
  await expect(page.getByText(/Horaires · modification vérifiée/)).toBeVisible()
  await expect(page.locator('input[name="end"]')).toHaveValue("06:45")
  await page.locator("summary").filter({ hasText: "Gestes rapides" }).click()
  await page.getByText("Lire · Gestes rapides").click()
  await page.getByText("Activer les gestes rapides", { exact: true }).click()
  await expect(page.getByText("Désactiver les gestes rapides")).toBeVisible()
  expect(log.slice(-8)).toEqual([...Array(4).fill(0xffff90a2), ...Array(4).fill(0xffff90c5)])
})
test("D399 distinguishes monitoring flags from the configured measurement interval", async ({
  page,
}) => {
  const log = await connect(page, "ready", "D399")
  await page.getByText("Unités, suivi et objectifs").click()
  for (const name of ["Suivi cardiaque", "Suivi SpO₂", "Suivi du stress"]) {
    await page.getByRole("button", { name: "Lire · " + name }).click()
    await expect(page.getByText(name + " · activé", { exact: true })).toBeVisible()
  }
  await section(page, "Santé")
  await page.getByText("Lire le suivi avancé du sommeil").click()
  await expect(page.getByText("Suivi avancé activé")).toBeVisible()
  await page.getByText("Lire l’intervalle de mesure du pouls").click()
  await expect(page.getByText(/Intervalle configuré · 5 min/)).toBeVisible()
  expect(log.slice(-5)).toEqual([0x9b0002, 0x9b0002, 0x9b0002, 0xffff9096, 0xffff908c])
  await page.getByText("Désactiver le suivi avancé", { exact: true }).click()
  await expect(page.getByText("Suivi avancé désactivé", { exact: true })).toBeVisible()
  const pulse = page.getByRole("group", { name: "Intervalle du pouls" })
  await expect(pulse.getByRole("button", { name: "5 min" })).toBeDisabled()
  await pulse.getByRole("button", { name: "10 min" }).click()
  await expect(page.getByText(/Intervalle configuré · 10 min/)).toBeVisible()
  await expect(pulse.getByRole("button", { name: "10 min" })).toBeDisabled()
  expect(log.slice(-6)).toEqual([...Array(3).fill(0xffff9096), ...Array(3).fill(0xffff908c)])
})

test("Watch 3 Pro sends a local message only after a visible notification test", async ({ page }) => {
  const log = await connect(page, "ready", "D399")
  await section(page, "Outils")
  await expect(page.getByText("Message sur la montre", { exact: true })).toHaveCount(0)
  await section(page, "Montre")
  await page.getByText("Notification de test").click()
  await page.getByRole("button", { name: "Non", exact: true }).click()
  await section(page, "Outils")
  await expect(page.getByText("Message sur la montre", { exact: true })).toHaveCount(0)
  await section(page, "Montre")
  await page.getByText("Notification de test").click()
  await page.getByRole("button", { name: "Oui, reçu" }).click()
  await section(page, "Outils")
  await page.getByText("Message sur la montre", { exact: true }).click()
  await page.getByLabel("Texte du message").fill("Bonjour")
  await page.getByText("Envoyer à la montre", { exact: true }).click()
  await expect.poll(() => log.filter((n) => n === 0x650001).length).toBe(3)
  await expect(page.getByLabel("Texte du message")).toHaveValue("")
})
test("calendar preview is local, sends only selected reminders and checks the result", async ({
  page,
}) => {
  const log = await connect(page, "ready", "D398")
  await section(page, "Outils")
  await page.getByText("Importer un calendrier").click()
  const file = {
    name: "test.ics",
    mimeType: "text/calendar",
    buffer: Buffer.from(
      "BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:Rendez-vous du matin\nDTSTART:20900308T090000Z\nEND:VEVENT\nBEGIN:VEVENT\nSUMMARY:Visite privée\nDTSTART:20900408T090000Z\nEND:VEVENT\nEND:VCALENDAR",
    ),
  }
  await page.getByLabel("Fichier calendrier").setInputFiles(file)
  await expect(page.getByText("Comparer aux rappels")).toBeVisible()
  expect(log).not.toContain(0xffff9072)
  await page.getByText("Comparer aux rappels").click()
  await page.getByRole("checkbox", { name: /Rendez-vous du matin/ }).check()
  expect(log.filter((n) => n === 0xffff9072)).toHaveLength(1)
  await page.getByText("Ajouter la sélection (1)").click()
  await expect(page.getByText("Rappels ajoutés et vérifiés sur la montre.")).toBeVisible()
  expect(log.filter((n) => n === 0xffff9072)).toHaveLength(4)
  await expect(page.getByRole("checkbox", { name: /Visite privée/ })).not.toBeChecked()
  await page.getByText("Fermer le calendrier").click()
  await expect(page.getByText("Visite privée")).toHaveCount(0)
  await page.getByText("Rappels", { exact: true }).click()
  await page.getByText("Lire · Rappels").click()
  await expect(page.getByText("Rendez-vous du matin", { exact: false }).first()).toBeVisible()
  await expect(page.getByText("Exporter vers l’agenda")).toBeVisible()
  await expect(page.getByText("Visite privée")).toHaveCount(0)
  expect(await page.evaluate(() => document.body.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
})

test("D399 reads crown shortcuts and preserves the sport and call when changing music", async ({
  page,
}) => {
  const log = await connect(page, "ready", "D399")
  await page.getByText("Raccourcis de la couronne", { exact: true }).click()
  await page.getByText("Lire · Raccourcis de la couronne").click()
  await expect(page.getByLabel("Au repos", { exact: true })).toHaveValue("5")
  await page.getByLabel("Pendant la lecture", { exact: true }).selectOption("4")
  await page.getByText("Enregistrer les raccourcis").click()
  await expect(
    page.getByText("Raccourcis de la couronne · modification vérifiée sur la montre."),
  ).toBeVisible()
  expect(log.filter((n) => n === 0xffff9092)).toHaveLength(4)
  await expect(page.getByLabel("Pendant la lecture", { exact: true })).toHaveValue("4")
  expect(await page.evaluate(() => document.body.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
})

test("D399 distinguishes both wrist gestures on the same command", async ({ page }) => {
  const log = await connect(page, "ready", "D399")
  for (const name of ["Rotation du poignet", "Secousse du poignet"]) {
    const summary = page.getByText(name, { exact: true })
    await summary.click()
    await page.getByText("Lire · " + name).click()
    const field = page.getByLabel("Pendant un exercice", { exact: true })
    await expect(field).toHaveValue("1")
    await field.selectOption("0")
    await page.getByText("Enregistrer les raccourcis").click()
    await expect(page.getByText(name + " · modification vérifiée sur la montre.")).toBeVisible()
    await expect(field).toHaveValue("0")
    await summary.click()
  }
  expect(log.filter((n) => n === 0xffff9092)).toHaveLength(8)
})

for (const id of ["D398", "D399"]) {
  test(id + " screen size read is manual and specific to Watch 3 Pro", async ({ page }) => {
    const log = await connect(page, "ready", id)
    await section(page, "Écran")
    const read = page.getByRole("button", { name: "Lire la résolution de l’écran" })
    expect(log.slice(4)).toEqual([])
    if (id === "D398") return expect(read).toHaveCount(0)
    await read.click()
    await expect(page.getByText("Résolution indiquée par la montre · 466 × 466 px")).toBeVisible()
    expect(log.slice(4)).toEqual([0xffff907f])
  })
}

test("D399 reads both reminder windows using V2 and never offers a legacy write", async ({ page }) => {
  const log = await connect(page, "ready", "D399")
  for (const name of ["standing", "water"]) {
    await page.getByLabel("Réglage à lire").selectOption(name)
    await page.getByText("Lire sur la montre").click()
    await expect(page.getByText("Toutes les 45 min")).toBeVisible()
    await expect(page.getByText("Plage active · 09:00 – 21:00")).toBeVisible()
    await expect(
      page.getByText(name === "standing" ? "Pause · 12:00 – 14:00" : "Pause · Désactivée"),
    ).toBeVisible()
    await expect(page.getByRole("button", { name: "Enregistrer", exact: true })).toHaveCount(0)
  }
  expect(log.slice(4)).toEqual([0xffff90e0, 0xffff90e1])
})

test("D398 isolates a silent pulse request and discards its late reply without closing the session", async ({
  page,
}) => {
  const events: WatchEvents = {}
  const log = await connect(page, "no-pulse", "D398", events)
  await section(page, "Santé")
  await page.getByText("Pouls en séance · Expérimental").click()
  const read = page.getByText("Lire le pouls de la séance")
  await read.click()
  await expect(page.getByText(/Aucun pouls reçu.*session reste ouverte/)).toBeVisible({ timeout: 9000 })
  await expect(page.locator("body")).toHaveAttribute("data-listen", "1")
  await read.click()
  await expect(page.getByText(/Réponse précédente encore attendue/)).toBeVisible()
  await page.getByText("Lire le score d’activité").click()
  await expect(page.getByText("121 points")).toBeVisible()
  await events.workout!(0xa078, [69, ...Array(18).fill(0)])
  await expect(page.getByText("69 bpm")).toHaveCount(0)
  await read.click()
  await expect(page.getByText("115 bpm")).toBeVisible()
  expect(log.slice(4)).toEqual([0xffff9078, 0xffff9079, 0xffff9078])
})

test("D398 missing heart monitoring reply leaves oxygen and stress available", async ({ page }) => {
  const log = await connect(page, "no-pulse")
  await section(page, "Santé")
  await page.getByRole("button", { name: "Lire · Suivi cardiaque" }).click()
  await expect(page.getByText(/Lecture sans réponse/)).toBeVisible({ timeout: 9000 })
  await page.getByRole("button", { name: "Lire · Suivi SpO₂" }).click()
  await expect(page.getByText("Suivi SpO₂ · activé")).toBeVisible()
  await page.getByRole("button", { name: "Lire · Suivi du stress" }).click()
  await expect(page.getByText("Suivi du stress · activé")).toBeVisible()
  await page.getByRole("button", { name: "Lire · Suivi cardiaque" }).click()
  await expect(page.getByText(/Réponse précédente encore attendue/)).toBeVisible()
  expect(log.slice(4)).toEqual([0x9b0002, 0x9b0002, 0x9b0002])
})

test("D398 listens for active workout reports only while open, with zero outbound requests", async ({
  page,
}) => {
  const events: WatchEvents = {}
  await page.setViewportSize({ width: 320, height: 740 })
  const log = await connect(page, "ready", "D398", events)
  await section(page, "Santé")
  await page.clock.install()
  const toggle = page.getByText("Pouls en séance · Expérimental")
  await toggle.click()
  const send = events.workout!
  const body = [...Buffer.from("450000000000110000000a0000000000000000", "hex")]
  const read = page.getByText("69 bpm")
  await send(0xa078, body)
  await expect(read).toHaveCount(0)
  await page.getByText("Suivre la séance", { exact: true }).click()
  await expect(page.getByText("En attente de la montre…", { exact: true })).toBeVisible()
  await send(0xa078, body)
  await expect(read).toBeVisible()
  await expect(page.getByText("17", { exact: true })).toBeVisible()
  await expect(page.getByText("10", { exact: true })).toBeVisible()
  await page.clock.fastForward(11000)
  await expect(read).toHaveCount(0)
  await expect(page.getByText("Aucune mesure récente.", { exact: true })).toBeVisible()
  await send(0xa078, [0, ...body.slice(1)])
  await expect(read).toHaveCount(0)
  await expect(page.getByText("Pas encore de mesure du pouls.")).toBeVisible()
  await send(0xa078, body)
  await expect(read).toBeVisible()
  await send(0xa076, [0, 1, 3])
  await expect(read).toHaveCount(0)
  await send(0xa078, body)
  await expect(read).toBeVisible()
  await send(0xa078, [99])
  await expect(read).toHaveCount(0)
  await send(0xa078, body)
  await expect(read).toBeVisible()
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(1)
  await page.getByText("Arrêter l’écoute").click()
  await send(0xa078, body)
  await expect(read).toHaveCount(0)
  await page.getByText("Suivre la séance", { exact: true }).click()
  await send(0xa078, body)
  await expect(read).toBeVisible()
  await toggle.click()
  await expect(read).toHaveCount(0)
  await toggle.click()
  await send(0xa078, body)
  await expect(read).toHaveCount(0)
  await page.getByText("Suivre la séance", { exact: true }).click()
  await send(0xa078, body)
  await expect(read).toBeVisible()
  await section(page, "Montre")
  await section(page, "Santé")
  await expect(read).toHaveCount(0)
  expect(log.slice(4)).toEqual([])
})

test("CMF dashboard sync shows a dated pulse, browsable readings and other days without another fetch", async ({
  page,
}) => {
  const commands = await connect(page)
  await page.getByRole("button", { name: "Synchroniser mes mesures" }).click()
  await expect(page.getByText("81 bpm")).toBeVisible()
  await expect(page.getByText("Dernier pouls de l’historique")).toBeVisible()
  await expect(page.getByText("En direct", { exact: true })).toHaveCount(0)
  await page.getByRole("button", { name: /Santé CMF/ }).click()
  const chart = page.getByRole("slider", { name: "Explorer les relevés cardiaques" })
  await expect(chart).toHaveAttribute("aria-valuetext", /81 battements/)
  await chart.press("Home")
  await expect(chart).toHaveAttribute("aria-valuetext", /79 battements/)
  await page.getByRole("button", { name: "Jour précédent avec des mesures" }).click()
  await expect(page.getByText(/Fréquence cardiaque · 65 bpm/)).toBeVisible()
  await expect(chart).toHaveCount(0)
  await page.getByRole("button", { name: "Jour suivant avec des mesures" }).click()
  await expect(chart).toHaveAttribute("aria-valuetext", /81 battements/)
  await section(page, "Montre")
  await page.getByRole("button", { name: "Lecteur musical" }).click()
  await page.getByText("Quitter le lecteur").click()
  await expect(page.getByText("81 bpm")).toBeVisible()
  expect(commands.filter((cmd) => d398History.includes(cmd))).toEqual(d398History)
  await page.getByText("Fermer la session", { exact: true }).click()
  await expect(page.getByText("81 bpm")).toHaveCount(0)
  await expect(page.getByText("Synchroniser mes mesures")).toHaveCount(0)
})

test("CMF health tab reads, changes and verifies automatic heart monitoring separately from measurements", async ({
  page,
}) => {
  const log = await connect(page)
  await section(page, "Santé")
  const toggle = page.getByRole("switch", { name: "Suivi cardiaque" })
  await expect(toggle).toHaveCount(0)
  await page.getByRole("button", { name: "Lire · Suivi cardiaque" }).click()
  await expect(toggle).toBeChecked()
  await toggle.click()
  await expect(toggle).not.toBeChecked()
  await expect(page.getByText("Suivi cardiaque · désactivé", { exact: true })).toBeVisible()
  expect(log.slice(4)).toEqual([0x9b0002, 0x9b0002, 0x9b0001, 0x9b0002])
})
