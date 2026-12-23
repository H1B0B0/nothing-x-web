import { test } from "node:test"
import assert from "node:assert/strict"
import { inspectChannels, watchServices } from "../src/device/watchChannels.ts"

async function inspect(properties: Partial<BluetoothCharacteristicProperties> | string) {
  const calls: number[] = []
  const server = {
    async getPrimaryService(id: number) {
      if (id !== 0x180d) throw new DOMException("private", "NotFoundError")
      return {
        async getCharacteristic(id: number) {
          calls.push(id)
          if (typeof properties === "string") throw new DOMException("private", properties)
          return { properties }
        },
      }
    },
  } as unknown as BluetoothRemoteGATTServer
  const report = await inspectChannels(server, new AbortController().signal)
  assert.deepEqual(calls, [0x2a37])
  return report.find((c) => c.code === "180D/2A37")
}

test("heart rate flags distinguish indication and read-only without expanding discovery", async () => {
  assert.ok(!watchServices.includes(0x180d))
  const indication = await inspect({ indicate: true, write: true })
  assert.equal(indication?.status, "Exposé")
  assert.deepEqual(indication?.properties, { notify: false, indicate: true, read: false })
  const readable = await inspect({ read: true })
  assert.equal(readable?.status, "Partiel")
  assert.deepEqual(readable?.properties, { notify: false, indicate: false, read: true })
})

test("heart rate diagnostic separates denial, missing characteristic and temporary failure without raw errors", async () => {
  for (const [reason, status] of [
    ["SecurityError", "Accès refusé"],
    ["NotAllowedError", "Accès refusé"],
    ["NotFoundError", "Partiel"],
    ["NetworkError", "Indisponible"],
  ]) {
    assert.deepEqual(await inspect(reason), { code: "180D/2A37", label: "Capteur cardiaque", status })
  }
})

test("a missing service differs from a missing characteristic", async () => {
  const server = {
    async getPrimaryService() {
      throw new DOMException("private", "NotFoundError")
    },
  } as unknown as BluetoothRemoteGATTServer
  const report = await inspectChannels(server, new AbortController().signal)
  assert.equal(report.length, 4)
  assert.ok(report.every((channel) => channel.status === "Absent" && !channel.properties))
})
