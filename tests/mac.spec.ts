import { test, expect, type WebSocketRoute } from "@playwright/test"
import { createHmac } from "node:crypto"
import { mockSerial } from "./mockSerial"

const key = "1234567890abcdef1234567890abcdef"
const url = "ws://127.0.0.1:49735/"
const sign = (message: string) => createHmac("sha256", key).update(message).digest("base64")

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "platform", { value: "MacIntel" }))
})

test("Mac menu pairs explicitly, only accepts live commands and forgets the link", async ({ page }) => {
  let menu: WebSocketRoute | undefined
  let challenge = ""
  let latest = ""
  await page.routeWebSocket(url, (ws) => {
    menu = ws
    const server = "b".repeat(32)
    ws.onMessage((data) => {
      if (!challenge) {
        expect(data).toMatch(/^[a-f0-9]{32}$/)
        challenge = data + server
        ws.send(server + " " + sign("menu:" + challenge))
      } else if (data === sign("web:" + challenge)) ws.send("ready")
      else latest = String(data)
    })
  })
  await mockSerial(page)
  await page.getByRole("button", { name: "Ajouter un appareil" }).click()
  await page.getByRole("button", { name: /B173/ }).click()
  await page.getByRole("button", { name: "Connecter", exact: true }).click()
  await expect(page.getByText("79%")).toBeVisible()
  expect(menu).toBeUndefined()
  await page.getByLabel("Réglages", { exact: true }).click()
  await page.getByText("Barre des menus Mac").click()
  await page.getByLabel("Code d’association").fill(key)
  await page.getByText("Associer", { exact: true }).click()
  await expect(page.getByText("Menu connecté")).toBeVisible()
  await expect.poll(() => latest).toContain('"anc":1')
  const { id } = JSON.parse(latest)
  expect(id).toBeGreaterThan(0)
  expect(latest).not.toContain(key)
  menu!.send(id + 1 + " 7")
  menu!.send(id + " 7 unexpected")
  menu!.send(id + " mic")
  await expect.poll(() => latest).toContain('"mic":true')
  expect(JSON.parse(latest).anc).toBe(1)
  menu!.send(id + " 7")
  await expect.poll(() => latest).toContain('"anc":7')
  await page.getByRole("button", { name: "Dissocier ce navigateur" }).click()
  expect(await page.evaluate(() => localStorage.getItem("nxw.macMenu"))).toBeNull()
})

test("an untrusted local listener receives no device data or secret", async ({ page }) => {
  const packets: string[] = []
  await page.routeWebSocket(url, (ws) => {
    ws.onMessage((data) => {
      packets.push(String(data))
      ws.send("ready")
    })
  })
  await page.goto("/#settings")
  await page.getByText("Barre des menus Mac").click()
  await page.getByLabel("Code d’association").fill(key)
  await page.getByText("Associer", { exact: true }).click()
  await expect(page.getByText(/Code incorrect/)).toBeVisible()
  expect(packets).toHaveLength(1)
  expect(packets[0]).toMatch(/^[a-f0-9]{32}$/)
  expect(packets[0]).not.toBe(key)
  expect(await page.evaluate(() => localStorage.getItem("nxw.macMenu"))).toBeNull()
})
