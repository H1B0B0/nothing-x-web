import { test } from "node:test"
import assert from "node:assert/strict"
import { Channel, vendor } from "../src/device/cmf/channel.ts"
import type { Packet } from "../src/device/cmf/frames.ts"
import { Transfer, pulseHint } from "../src/device/cmf/transfer.ts"

const now = Math.floor(Date.now() / 1000)
function pair(time: number, value: number) {
  const view = new DataView(new ArrayBuffer(8))
  view.setUint32(0, time, true)
  view.setUint32(4, value, true)
  return new Uint8Array(view.buffer)
}
function pulse(time: number, bpm: number) {
  return { family: 0x53, command: 1, body: pair(time, bpm) }
}
const finish = { family: vendor, command: 5, body: Uint8Array.of(2) }

function monitor() {
  const watch = new Channel({} as BluetoothRemoteGATTServer, () => {})
  const batches: Packet[][] = []
  const requests: number[] = []
  const transfer = new Transfer()
  watch.request = async (family, command, reply, body) => {
    requests.push(command)
    if (family === 0x5c) {
      assert.equal(command, 2)
      assert.equal(reply, null)
      assert.deepEqual(body, Uint8Array.of(0))
    } else if (command === 0x8005) {
      assert.equal(reply, 5)
      return Uint8Array.of(1)
    } else {
      assert.equal(command, 0x9057)
      assert.equal(reply, null)
      for (const packet of batches.shift()!) watch.onEvent!(packet)
    }
  }
  return {
    watch,
    requests,
    transfer,
    load: (...packets: Packet[]) => {
      batches.push(packets)
      return transfer.read(watch, "D398", () => {}, false)
    },
  }
}

test("A057 is a limited comparison hint and never a pulse record", async () => {
  const body = pair(now - 10, 78)
  assert.deepEqual(pulseHint(body, now), { time: now - 10, value: 78 })
  for (const bytes of [
    body.slice(0, 7),
    pair(now - 86401, 78),
    pair(now + 1, 78),
    pair(now, 29),
    pair(now, 241),
  ])
    assert.equal(pulseHint(bytes, now), undefined)
  const { load } = monitor()
  const result = await load({ family: vendor, command: 0xa057, body }, finish)
  assert.equal(result.latestPulse, undefined)
  assert.equal(result.total, 0)
  assert.equal(result.hint?.value, 78)
  assert.deepEqual(result.rows, [])
})

test("incremental D398 transfers retain distinct measurements until the session closes", async () => {
  const { load, requests, transfer, watch } = monitor()
  const first = pulse(now - 90, 77)
  const second = pulse(now - 60, 82)
  const start = await load(first, finish)
  assert.deepEqual(requests, [2, 0x8005, 0x9057])
  assert.equal(start.count, 1)
  const next = await load(first, second, finish)
  assert.equal(next.count, 1)
  assert.equal(next.total, 2)
  const empty = await load(finish)
  assert.equal(empty.count, 0)
  assert.equal(empty.total, 2)
  assert.deepEqual(empty.latestPulse, { time: now - 60, bpm: 82 })
  assert.equal(watch.onEvent, undefined)
  transfer.clear()
  const cleared = await load(finish)
  assert.equal(cleared.total, 0)
  assert.equal(cleared.latestPulse, undefined)
})

test("a missing record, a malformed pulse and an unknown packet have separate counts", async () => {
  const { load } = monitor()
  const result = await load(
    pulse(now - 25, 0),
    { family: 0x1234, command: 9, body: pair(now - 19, 62) },
    finish,
  )
  assert.equal(result.count, 0)
  assert.equal(result.skipped, 1)
  assert.equal(result.unknown, 1)
  assert.deepEqual(result.packets, [
    ["0053/0001", 1],
    ["1234/0009", 1],
  ])
  assert.equal(result.latestPulse, undefined)
  const next = await load(finish)
  assert.equal(next.skipped, 0)
  assert.equal(next.unknown, 0)
})

test("an idle D398 stream without its end marker never reports success", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] })
  const { load, watch } = monitor()
  const failed = assert.rejects(load(pulse(now - 10, 75)), /interrompu/)
  await new Promise<void>((resolve) => setImmediate(resolve))
  t.mock.timers.tick(15000)
  watch.onEvent!(pulse(now - 8, 77))
  t.mock.timers.tick(10000)
  assert.ok(watch.onEvent)
  t.mock.timers.tick(10001)
  await failed
  assert.equal(watch.onEvent, undefined)
})
