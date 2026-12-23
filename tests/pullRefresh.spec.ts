import { test, expect } from "@playwright/test"
import { mockSerial } from "./mockSerial"

test.use({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true })

test("pulling down in the PWA updates the connected device without a page reload or chooser", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const match = window.matchMedia.bind(window)
    window.matchMedia = (query) => match(query.includes("display-mode: standalone") ? "all" : query)
  })
  await mockSerial(page)
  await page.evaluate(() => {
    const request = navigator.serial.requestPort.bind(navigator.serial)
    let count = 0
    navigator.serial.requestPort = (options) => {
      document.body.dataset.chooser = String(++count)
      return request(options)
    }
  })
  await page.getByRole("button", { name: "Ajouter un appareil" }).click()
  await page.getByRole("button", { name: /B173/ }).click()
  await page.getByRole("button", { name: "Connecter", exact: true }).click()
  await expect(page.getByText("79%")).toBeVisible()
  const body = page.locator("body")
  await expect(body).toHaveAttribute("data-battery-reads", "1")
  const session = await page.context().newCDPSession(page)
  const start = { x: 180, y: 200 }
  const touch = (
    type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel",
    ...touchPoints: (typeof start)[]
  ) => session.send("Input.dispatchTouchEvent", { type, touchPoints })

  await touch("touchStart", start)
  await touch("touchMove", { x: 290, y: 300 })
  await touch("touchEnd")
  await touch("touchStart", start)
  await touch("touchMove", { x: 180, y: 315 })
  await touch("touchCancel")
  await expect(body).toHaveAttribute("data-battery-reads", "1")

  await touch("touchStart", start)
  await touch("touchMove", { x: 180, y: 245 })
  await touch("touchMove", { x: 180, y: 320 })
  await expect(page.getByText("Relâchez pour actualiser")).toBeVisible()
  await touch("touchEnd")
  await expect(body).toHaveAttribute("data-battery-reads", "2")
  await expect(body).toHaveAttribute("data-chooser", "1")
  await expect(page.getByText("79%")).toBeVisible()
})
