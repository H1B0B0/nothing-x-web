import { expect, test, type Page } from "@playwright/test"

async function connect(page: Page) {
  await page.addInitScript(() => {
    const count = (key: string) => {
      sessionStorage.setItem(key, String(Number(sessionStorage.getItem(key)) + 1))
    }
    const make = (id: string) => ({
      id,
      name: "CMF Watch Pro 2",
      gatt: {
        async connect() {
          count("connections")
          return {
            disconnect() {
              count("disconnects")
            },
            async getPrimaryService(service: number) {
              return {
                async getCharacteristic(field: number) {
                  if (service === 0xfff0) count("private")
                  if (field === 0x2a19)
                    return {
                      readValue: async () =>
                        new DataView(
                          Uint8Array.of(Number(sessionStorage.getItem("connections")) + 60).buffer,
                        ),
                    }
                  throw Error()
                },
              }
            },
          }
        },
      },
    })
    const watch = Object.assign(new EventTarget(), make("watch-A"))
    window.addEventListener("drop-watch", () => watch.dispatchEvent(new Event("gattserverdisconnected")))
    const other = make("watch-B")
    Object.defineProperty(navigator, "bluetooth", {
      value: {
        async requestDevice() {
          count("chooser")
          return watch
        },
        async getDevices() {
          count("authorized")
          switch (sessionStorage.getItem("simulate")) {
            case "removed":
              return [other]
            case "ambiguous":
              return [watch, make(watch.id)]
            default:
              return [other, watch]
          }
        },
      },
    })
  })
  await page.goto("/#model")
  await page.getByText("Montres CMF", { exact: true }).click()
  await page.getByRole("button", { name: /D398/ }).click()
  await expect(page.getByText("61%")).toBeVisible()
  await expect(page.getByRole("dialog")).toHaveCount(0)
}

test("reload reconnects the same watch, reads a fresh battery and respects manual disconnect", async ({
  page,
}) => {
  await connect(page)
  await page.reload()
  await expect(page.getByText("62%")).toBeVisible()
  await expect(page.getByRole("heading", { name: "CMF Watch Pro 2" })).toBeVisible()
  await expect(page.getByText("Réglages CMF")).toBeVisible()
  expect(await page.evaluate(() => sessionStorage.getItem("private"))).toBeNull()
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain("watch-A")
  await page.getByLabel("Déconnecter la montre").click()
  await page.reload()
  await expect(page.getByRole("button", { name: "Ajouter un appareil" })).toBeVisible()
  expect(await page.evaluate(() => [sessionStorage.connections, sessionStorage.chooser])).toEqual([
    "2",
    "1",
  ])
})

for (const mode of ["removed", "ambiguous", "disabled"]) {
  test(
    "watch reload avoids the picker and a wrong connection when permission is " + mode,
    async ({ page }) => {
      await connect(page)
      await page.evaluate((mode) => {
        if (mode === "disabled") localStorage.setItem("reconnect", "off")
        sessionStorage.setItem("simulate", mode)
        sessionStorage.removeItem("authorized")
      }, mode)
      await page.reload()
      await expect(page.getByRole("button", { name: "Ajouter un appareil" })).toBeVisible()
      if (mode !== "disabled") await page.waitForFunction(() => sessionStorage.authorized === "1")
      expect(await page.evaluate(() => [sessionStorage.connections, sessionStorage.chooser])).toEqual([
        "1",
        "1",
      ])
    },
  )
}

test("an unexpected loss never reconnects a Bluetooth grant without a saved CMF association", async ({
  page,
}) => {
  await connect(page)
  await expect(page.getByRole("button", { name: "Associer ma montre" })).toBeVisible()
  await page.clock.install()
  await page.evaluate(() => window.dispatchEvent(new Event("drop-watch")))
  await expect(page.getByRole("button", { name: "Ajouter un appareil" })).toBeVisible()
  await page.clock.fastForward(30_000)
  expect(await page.evaluate(() => [sessionStorage.connections, sessionStorage.chooser])).toEqual([
    "1",
    "1",
  ])
})
