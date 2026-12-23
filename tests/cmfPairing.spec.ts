import { test, expect, type Page } from "@playwright/test"
import { createCipheriv, createDecipheriv, createHash } from "node:crypto"
import { crc32 } from "node:zlib"

test.use({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true })

// This watch is entirely synthetic. Pairing is gated by a separate simulated tap at the wrist.
const pairingService = "77d4e67c-2fe2-2334-0d35-9ccd078f529c"
const fixture = Buffer.alloc(16, 0x37)
const iv = Buffer.from("5051525354555657606162636465665a", "hex")
const digest = (...parts: Buffer[]) => createHash("sha256").update(Buffer.concat(parts)).digest()
const session = [0xffff8049, 0xffff804b, 0xffff804d, 0x005c0001]

// Inspect only the shape of the test record. No credentials leave the browser.
async function savedPairing(page: Page) {
  return page.evaluate(async () => {
    if (!(await indexedDB.databases()).some((db) => db.name === "nxw.cmf")) return "absent"
    return new Promise<string>((resolve, reject) => {
      const open = indexedDB.open("nxw.cmf")
      open.onerror = () => reject(open.error)
      open.onsuccess = () => {
        const db = open.result
        const tx = db.transaction("pairings", "readonly")
        const entries = tx.objectStore("pairings")
        const key = entries.get("wrapping-key")
        const record = entries.get("watch:synthetic-d398")
        tx.onabort = () => reject(tx.error)
        tx.oncomplete = () => {
          if (!record.result) return resolve("absent")
          const { iv, ciphertext } = record.result
          const sealed =
            key.result instanceof CryptoKey &&
            !key.result.extractable &&
            key.result.algorithm.name === "AES-GCM" &&
            iv instanceof Uint8Array &&
            iv.length === 12 &&
            ciphertext instanceof ArrayBuffer &&
            ciphertext.byteLength === 32
          resolve(sealed ? "sealed" : "invalid")
        }
        db.close()
      }
    })
  })
}

async function chooseWatch(
  page: Page,
  available = true,
  variant: "crc" | "omitted" | "invalid" | "silent" = "crc",
) {
  let silent = variant === "silent"
  let owner: Buffer | undefined
  let key: Buffer | undefined
  const commands: number[] = []
  const messages: string[] = []
  page.on("console", (message) => messages.push(message.text()))

  // Implement the watch side independently of the PWA. Only retain command IDs in the log.
  await page.exposeFunction("watchReply", (data: number[]) => {
    const packet = Buffer.from(data)
    const family = packet.readUInt16BE(3)
    const command = packet.readUInt16BE(9)
    commands.push(family * 65536 + command)
    expect(packet[0]).toBe(0xf5)
    expect(packet.readUInt16BE(1)).toBe(packet.length - 11)
    expect(packet.readUInt16BE(5)).toBe(1)
    expect(packet.readUInt16BE(7)).toBe(1)

    const pairing = command === 0x8047
    if (command === 0x8049) key = owner
    let body = packet.subarray(11)
    if (!pairing) {
      if (!key) throw Error("Session attempted before consent")
      const decipher = createDecipheriv("aes-128-cbc", key, iv)
      body = Buffer.concat([decipher.update(body), decipher.final()])
    }
    const payload = body.subarray(0, -4)
    expect(body.readUInt32LE(payload.length)).toBe(crc32(payload))

    function reply(id: number, bytes: Buffer) {
      const crc = Buffer.alloc(4)
      crc.writeUInt32LE(crc32(bytes))
      let value = Buffer.concat([bytes, crc])
      if (!pairing) {
        const cipher = createCipheriv("aes-128-cbc", key!, iv)
        value = Buffer.concat([cipher.update(value), cipher.final()])
      }
      const header = Buffer.from("f500000000000100010000", "hex")
      header.writeUInt16BE(value.length, 1)
      header.writeUInt16BE(family, 3)
      header.writeUInt16BE(id, 9)
      return [...header, ...value]
    }
    if (pairing) {
      expect(payload.length).toBe(48)
      const app = payload.subarray(0, 16)
      expect(payload.subarray(16).equals(digest(app, fixture))).toBe(true)
      const watch = Buffer.alloc(16, 0x42)
      owner = digest(app, watch, fixture).subarray(0, 16)
      const proof = digest(watch, fixture)
      if (variant === "invalid") proof[0] ^= 1
      const packet = reply(0x0048, Buffer.concat([watch, proof]))
      return variant === "omitted" ? packet.slice(0, -4) : packet
    }
    if (command === 0x8049) return reply(0x0049, Buffer.from([0, 1, 2, 3, 4, 5]))
    if (command === 0x804b) {
      const nonce = Buffer.alloc(16, 4)
      const result = reply(0x004c, nonce)
      key = digest(nonce, owner!).subarray(0, 16)
      return result
    }
    if (command === 0x804d) return reply(0x0004, Buffer.of(1))
    if (family === 0xffff && command === 0x8006) {
      // Startup and idle probes carry the same command byte, even on a silent watch.
      expect([...payload]).toEqual([0xa5])
      return []
    }
    if (family === 0x5c && command === 2) return []
    if (family === 0xffff && command === 0x8005) return []
    if (family === 0x5c && command === 1) {
      if (!silent) return reply(1, Buffer.of(86, 0))
      silent = false
      return []
    }
    throw Error("Unexpected command during pairing")
  })

  await page.addInitScript(
    ({ available, pairingService }) => {
      function receiver(label: string) {
        const target = new EventTarget()
        return Object.assign(target, {
          value: new DataView(new ArrayBuffer(0)),
          properties: { notify: true },
          async startNotifications() {
            document.body.dataset[label] = "on"
            return this
          },
          async stopNotifications() {
            document.body.dataset[label] = "off"
            return this
          },
          notify(part: Uint8Array) {
            this.value = new DataView(Uint8Array.from(part).buffer)
            target.dispatchEvent(new Event("characteristicvaluechanged"))
          },
        })
      }
      const pairing = receiver("pairing")
      const commands = receiver("commands")
      window.addEventListener("watch-confirm", (event) => {
        const text = (event as CustomEvent<string>).detail
        const bytes = new TextEncoder().encode(text)
        pairing.notify(bytes.slice(0, 6))
        pairing.notify(bytes.slice(6, 26))
        if (bytes.length > 26) pairing.notify(bytes.slice(26))
      })
      const server = {
        connected: true,
        disconnect() {},
        async getPrimaryService(service: BluetoothServiceUUID) {
          const setup = service === pairingService && available
          if (!setup && service !== 0xfff0) throw new DOMException("Missing service", "NotFoundError")
          return {
            async getCharacteristic(id: BluetoothCharacteristicUUID) {
              if (id === (setup ? "77d4ff02-2fe2-2334-0d35-9ccd078f529c" : 0xfff1))
                return setup ? pairing : commands
              if (id !== (setup ? "77d4ff01-2fe2-2334-0d35-9ccd078f529c" : 0xfff2))
                throw new DOMException("Missing characteristic", "NotFoundError")
              return {
                properties: { write: true },
                async writeValueWithResponse(value: Uint8Array) {
                  const data = document.body.dataset
                  data.writes = String(Number(data.writes ?? 0) + 1)
                  if (setup) {
                    if (new TextDecoder().decode(value) !== "AT GETSECRET" || data.pairing !== "on")
                      throw Error("Unexpected pairing request")
                    data.requests = String(Number(data.requests ?? 0) + 1)
                    return
                  }
                  const watch = window as unknown as { watchReply(bytes: number[]): Promise<number[]> }
                  const result = Uint8Array.from(await watch.watchReply([...value]))
                  if (!result.length) return
                  commands.notify(result.slice(0, 8))
                  commands.notify(result.slice(8))
                },
              }
            },
          }
        },
      }
      const watch = Object.assign(new EventTarget(), {
        id: "synthetic-d398",
        name: "CMF Watch Pro 2",
        gatt: {
          connect: async () => {
            sessionStorage.connects = String(Number(sessionStorage.connects || 0) + 1)
            server.connected = true
            return server
          },
        },
      })
      window.addEventListener("mock-loss", () => {
        server.connected = false
        watch.dispatchEvent(new Event("gattserverdisconnected"))
      })
      Object.defineProperty(navigator, "bluetooth", {
        value: {
          getDevices: async () => (sessionStorage.restoreWatch ? [watch] : []),
          requestDevice: async (options: RequestDeviceOptions) => {
            if (!options.optionalServices?.includes(pairingService))
              throw Error("Missing pairing service permission")
            sessionStorage.pickers = String(Number(sessionStorage.pickers || 0) + 1)
            return watch
          },
        },
      })
    },
    { available, pairingService },
  )

  await page.goto("/#model")
  await page.getByText("Montres CMF", { exact: true }).click()
  await page.getByRole("button", { name: /D398/ }).click()
  await page.getByRole("button", { name: "Associer ma montre", exact: true }).click()
  const send = page.getByRole("button", { name: "Envoyer la demande" })
  const body = page.locator("body")
  await expect(send).toBeVisible()
  await expect(body).not.toHaveAttribute("data-writes")
  await send.click()
  if (available) {
    await expect(body).toHaveAttribute("data-requests", "1")
    await expect(body).toHaveAttribute("data-writes", "1")
    expect(commands).toEqual([])
  }

  return {
    commands,
    body,
    respond: (accept: boolean) =>
      page.evaluate(
        (detail) => {
          window.dispatchEvent(new CustomEvent("watch-confirm", { detail }))
        },
        accept ? "GETSECRET:" + fixture.toString("hex") + ",OK\r\n" : "GETSECRET:ERROR\r\n",
      ),
    async checkPrivacy() {
      const storage = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))
      const output = [storage, ...messages, await body.innerText()].join(" ").toLowerCase()
      for (const value of [fixture, owner, key]) {
        if (value) expect(output.includes(value.toString("hex"))).toBe(false)
      }
    },
  }
}

test("D398 pairs only after wrist confirmation and can reopen locally without another pairing", async ({
  page,
}) => {
  const watch = await chooseWatch(page)
  const battery = page.getByText(/Batterie CMF · 86 %/)
  await expect(page.getByRole("button", { name: "Annuler le jumelage" })).toBeVisible()
  await expect(battery).toHaveCount(0)
  await watch.respond(true)
  await expect(battery).toBeVisible()
  expect(watch.commands).toEqual([0xffff8047, ...session])
  await expect(watch.body).toHaveAttribute("data-pairing", "off")
  await page.getByRole("button", { name: "Fermer la session", exact: true }).click()
  await expect(battery).toHaveCount(0)
  await expect(watch.body).toHaveAttribute("data-commands", "off")
  expect(await savedPairing(page)).toBe("sealed")
  await page.getByRole("button", { name: "Ouvrir ma session", exact: true }).click()
  await expect(battery).toBeVisible()
  await expect(watch.body).toHaveAttribute("data-requests", "1")
  expect(watch.commands).toEqual([0xffff8047, ...session, ...session])
  await page.getByRole("button", { name: "Fermer la session", exact: true }).click()
  page.once("dialog", (dialog) => dialog.accept())
  await page.getByRole("button", { name: "Oublier sur cet appareil" }).click()
  await expect(page.getByText("Association locale effacée.")).toBeVisible()
  expect(await savedPairing(page)).toBe("absent")
  expect(watch.commands).toEqual([0xffff8047, ...session, ...session])
  await watch.checkPrivacy()
})

async function visibility(page: Page, hidden: boolean) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "hidden", { configurable: true, value })
    document.dispatchEvent(new Event("visibilitychange"))
  }, hidden)
}

test("D398 keeps a saved session and dashboard readings when settings are folded", async ({ page }) => {
  const watch = await chooseWatch(page)
  await watch.respond(true)
  const battery = page.getByText(/Batterie CMF · 86 %/)
  await expect(battery).toBeVisible()
  const toggle = page.getByText("Réglages CMF", { exact: true })
  await toggle.click()
  await expect(battery).toBeHidden()
  await expect(page.getByText("86%", { exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Accéder à ma montre" })).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Écouter le pouls CMF" })).toBeEnabled()
  await toggle.click()
  await expect(battery).toBeVisible()
  expect(watch.commands).toEqual([0xffff8047, ...session])
  await page.getByRole("button", { name: "Fermer la session", exact: true }).click()
  await expect(watch.body).toHaveAttribute("data-commands", "off")
  await expect(page.getByText("86%", { exact: true })).toHaveCount(0)
})

test("D398 resumes a saved session on reload and foreground, never after manual stop", async ({
  page,
}) => {
  const watch = await chooseWatch(page)
  const battery = page.getByText(/Batterie CMF · 86 %/)
  await watch.respond(true)
  await expect(battery).toBeVisible()
  await page.evaluate(() => {
    sessionStorage.restoreWatch = "yes"
  })
  await page.reload()
  await expect(battery).toBeVisible({ timeout: 10000 })
  await expect(page.getByText("Session CMF ouverte", { exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Ouvrir ma session" })).toHaveCount(0)
  expect(watch.commands).toEqual([0xffff8047, ...session, ...session])
  await page.getByRole("button", { name: "Écouter le pouls CMF" }).click()
  await expect(page.getByText(/Écoute active pendant/)).toBeVisible()
  await visibility(page, true)
  await expect(watch.body).toHaveAttribute("data-commands", "off")
  await expect(battery).toHaveCount(0)
  await page.clock.install()
  await visibility(page, false)
  await expect(battery).toBeVisible()
  await expect(page.getByText(/Écoute active pendant/)).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Activer la sonnerie depuis la montre" })).toBeVisible()
  expect(watch.commands).toEqual([0xffff8047, ...session, ...session, ...session])
  await page.clock.fastForward(16 * 60000)
  await expect.poll(() => watch.commands.at(-1)).toBe(0xffff8006)
  await page.clock.fastForward(2000)
  await expect(page.getByText(/dernier contrôle de liaison/)).toBeVisible()
  await expect(battery).toBeVisible()
  await page.getByRole("button", { name: "Fermer la session", exact: true }).click()
  await visibility(page, true)
  await visibility(page, false)
  await expect(page.getByRole("button", { name: "Ouvrir ma session" })).toBeVisible()
  await expect(watch.body).toHaveAttribute("data-commands", "off")
  expect(watch.commands).toEqual([0xffff8047, ...session, ...session, ...session, 0xffff8006])
  await watch.checkPrivacy()
})

test("D398 reconnects the original paired watch only after the PWA returns to the foreground", async ({
  page,
}) => {
  const watch = await chooseWatch(page)
  const battery = page.getByText(/Batterie CMF · 86 %/)
  await watch.respond(true)
  await expect(battery).toBeVisible()
  await page.clock.install()
  const lose = () =>
    page.evaluate(() => {
      window.dispatchEvent(new Event("mock-loss"))
    })
  await visibility(page, true)
  await expect(watch.body).toHaveAttribute("data-commands", "off")
  await lose()
  await page.clock.fastForward(8000)
  await expect(battery).toHaveCount(0)
  expect(await page.evaluate(() => sessionStorage.connects)).toBe("1")
  await visibility(page, false)
  await page.clock.fastForward(750)
  await expect(battery).toBeVisible()
  expect(await page.evaluate(() => [sessionStorage.pickers, sessionStorage.connects])).toEqual([
    "1",
    "2",
  ])
  expect(watch.commands).toEqual([0xffff8047, ...session, ...session])
  await page.getByRole("button", { name: "Fermer la session", exact: true }).click()
  await lose()
  await page.clock.fastForward(8000)
  await expect(battery).toHaveCount(0)
  expect(await page.evaluate(() => sessionStorage.connects)).toBe("2")
})

test("D398 restores the saved channel only once after an interrupted stream without replaying history", async ({
  page,
}) => {
  const watch = await chooseWatch(page)
  await watch.respond(true)
  const sync = page.getByRole("button", { name: "Synchroniser mes mesures" })
  await expect(sync).toBeVisible()
  page.once("dialog", (dialog) => dialog.accept())
  await sync.click()
  await expect(page.getByText(/Session rétablie/)).toBeVisible({ timeout: 12000 })
  await expect(sync).toBeEnabled()
  expect(watch.commands).toEqual([0xffff8047, ...session, 0x005c0002, 0xffff8005, ...session])
  await watch.checkPrivacy()
})

test("D398 honors disabled automatic reconnection even when selected again", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("reconnect", "off")
  })
  const watch = await chooseWatch(page)
  await watch.respond(true)
  await expect(page.getByText(/Batterie CMF · 86 %/)).toBeVisible()
  await page.getByLabel("Déconnecter la montre").click()
  await page.getByRole("button", { name: "Ajouter un appareil", exact: true }).click()
  await page.getByText("Montres CMF", { exact: true }).click()
  await page.getByRole("button", { name: /D398/ }).click()
  await expect(page.getByText("Montre associée ici")).toBeVisible()
  await page.getByText("Accéder à ma montre").click()
  await expect(page.getByRole("button", { name: "Ouvrir ma session" })).toBeVisible()
  expect(watch.commands).toEqual([0xffff8047, ...session])
})

test("D398 keeps the pairing after a silent first battery query without setting the clock", async ({
  page,
}) => {
  const watch = await chooseWatch(page, true, "silent")
  const battery = page.getByText(/Batterie CMF · 86 %/)
  await watch.respond(true)
  await expect(page.getByRole("button", { name: "Réessayer la lecture" })).toBeVisible({
    timeout: 12_000,
  })
  await expect(battery).toHaveCount(0)
  expect(watch.commands.filter((id) => id !== 0xffff8006)).toEqual([0xffff8047, ...session])
  await page.getByRole("button", { name: "Fermer la session", exact: true }).click()
  expect(await savedPairing(page)).toBe("sealed")
  await page.getByRole("button", { name: "Ouvrir ma session", exact: true }).click()
  await expect(battery).toBeVisible()
  await expect(watch.body).toHaveAttribute("data-requests", "1")
  expect(watch.commands).not.toContain(0xffff8004)
  expect(watch.commands.filter((id) => id !== 0xffff8006)).toEqual([0xffff8047, ...session, ...session])
  await watch.checkPrivacy()
})

test("D398 accepts the documented short response with a valid watch proof", async ({ page }) => {
  const watch = await chooseWatch(page, true, "omitted")
  await watch.respond(true)
  await expect(page.getByText(/Batterie CMF · 86 %/)).toBeVisible()
  expect(watch.commands).toEqual([0xffff8047, ...session])
})

test("D398 stops before authentication when the watch reply is invalid", async ({ page }) => {
  const watch = await chooseWatch(page, true, "invalid")
  await watch.respond(true)
  await expect(page.getByText(/La réponse de la montre ne correspond pas/)).toBeVisible()
  expect(await savedPairing(page)).toBe("absent")
  expect(watch.commands).toEqual([0xffff8047])
  await watch.checkPrivacy()
})

for (const mode of ["missing", "declined", "cancelled", "hidden"] as const) {
  test("D398 stops pairing without starting a session · " + mode, async ({ page }) => {
    const watch = await chooseWatch(page, mode !== "missing")
    if (mode === "missing") {
      await expect(page.getByText(/Jumelage indisponible/)).toBeVisible()
      await expect(watch.body).not.toHaveAttribute("data-writes")
    } else {
      if (mode === "declined") {
        await watch.respond(false)
        await expect(page.getByText(/Jumelage refusé/)).toBeVisible()
      } else if (mode === "hidden") {
        await page.evaluate(() => {
          Object.defineProperty(document, "hidden", { value: true })
          document.dispatchEvent(new Event("visibilitychange"))
        })
      } else {
        await page.getByRole("button", { name: "Annuler le jumelage" }).click()
      }
      await expect(watch.body).toHaveAttribute("data-pairing", "off")
      await watch.respond(true) // a delayed consent must not revive the abandoned request
      await expect(watch.body).toHaveAttribute("data-writes", "1")
    }
    await expect(page.getByRole("button", { name: "Ouvrir ma session" })).toHaveCount(0)
    await expect(page.getByText(/Batterie CMF/)).toHaveCount(0)
    expect(watch.commands).toEqual([])
    expect(await savedPairing(page)).toBe("absent")
    await watch.checkPrivacy()
  })
}

test("an unreadable pairing store cannot trigger first pairing or block manual entry", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(IDBObjectStore.prototype, "count", {
      value() {
        throw new DOMException("Storage denied", "SecurityError")
      },
    })
    const server = {
      connected: true,
      disconnect() {},
      async getPrimaryService(id: BluetoothServiceUUID) {
        if (typeof id === "string") document.body.dataset.setup = "unexpected"
        if (id !== 0xfff0) throw new DOMException("Missing service", "NotFoundError")
        return {}
      },
    }
    const watch = { name: "CMF Watch Pro 2", id: "test-locked", gatt: { connect: async () => server } }
    Object.defineProperty(navigator, "bluetooth", { value: { requestDevice: async () => watch } })
  })
  await page.goto("/#model")
  await page.getByText("Montres CMF", { exact: true }).click()
  await page.getByRole("button", { name: /D398/ }).click()
  await page.getByText("Réglages CMF").click()
  await expect(page.getByText(/Stockage local inaccessible/)).toBeVisible()
  await expect(page.getByRole("button", { name: "Envoyer la demande" })).toHaveCount(0)
  await expect(page.locator("body")).not.toHaveAttribute("data-setup")
  await page.getByText("Utiliser une clé existante", { exact: true }).click()
  await expect(page.getByLabel("Clé CMF")).toBeVisible()
})
