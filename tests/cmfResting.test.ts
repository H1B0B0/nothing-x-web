import assert from "node:assert/strict"
import test from "node:test"
import { History } from "../src/device/cmf/history.ts"
import { records } from "../src/device/watchData.ts"

const start = 1750000000
function samples(width: 5 | 8, values: number[], time = start, family = 0xda) {
  const body = new Uint8Array(new ArrayBuffer(4 + width * values.length), 3, width * values.length)
  const data = new DataView(body.buffer, body.byteOffset, body.length)
  values.forEach((value, i) => {
    data.setUint32(width * i, time + i, true)
    if (width === 8) data.setUint32(width * i + 4, value, true)
    else data.setUint8(width * i + 4, value)
  })
  return { family, command: 1, body }
}

test("D398 combines compact and wide resting records once, apart from ordinary and workout pulse", () => {
  const history = new History()
  history.add(samples(5, [50, 60]), "D398")
  history.add(samples(8, [60, 70], start + 1), "D398")
  assert.equal(history.latestPulse, undefined)
  history.add(samples(8, [82], start, 0x53), "D398")
  history.add(samples(8, [170], start + 1, 0xe0), "D398")
  assert.deepEqual(history.latestPulse, { time: start, bpm: 82 })
  assert.deepEqual(history.rows[0].metrics, {
    rest: { min: 50, max: 70, count: 3, sum: 180 },
    hr: { min: 82, max: 82, count: 1, sum: 82 },
  })
  assert.equal(history.count, 5)
  assert.equal(history.skipped, 0)
})

test("D398 checks the entire 40-byte resting packet before choosing a width", () => {
  for (const width of [5, 8] as const) {
    const history = new History()
    const count = 40 / width
    const packet = samples(width, Array(count).fill(64))
    history.add(packet, "D398")
    assert.deepEqual(history.rows[0].metrics.rest, { min: 64, max: 64, count, sum: count * 64 })
    assert.equal(history.skipped, 0)
    const bad = new History()
    packet.body[39] = 255
    bad.add(packet, "D398")
    assert.equal(bad.count, 0)
    assert.equal(bad.skipped, 1)
  }
})

test("D398 rejects truncated, future and invalid resting records including nonzero upper bytes", () => {
  const history = new History()
  const bad = [
    samples(8, [0x1000042]),
    samples(8, [67, 201]),
    samples(5, [29]),
    samples(8, [61], Math.floor(Date.now() / 1000) + 3600),
    samples(5, [61], 0),
    samples(8, []),
    { family: 0xda, command: 1, body: samples(8, [61]).body.subarray(0, 7) },
  ]
  for (const packet of bad) history.add(packet, "D398")
  assert.equal(history.count, 0)
  assert.equal(history.rows.length, 0)
  assert.equal(history.skipped, bad.length)
})

test("wide resting records require both D398 and an explicit resting opcode", () => {
  const packet = samples(8, [61])
  const { body } = packet
  assert.throws(() => records("rest", new DataView(body.buffer, body.byteOffset, body.length)))
  for (const model of ["D395", "D399"] as const) {
    const history = new History()
    history.add(packet, model)
    assert.equal(history.count, 0)
    assert.equal(history.skipped, 1)
  }
  const history = new History()
  history.add({ ...packet, command: 2 }, "D398")
  assert.equal(history.count, 0)
})

test("workout pulse batches exclude out-of-range and future values like ordinary pulse", () => {
  const history = new History()
  history.add(samples(8, [150, 12, 241, 161], start, 0xe0), "D398")
  history.add(samples(8, [80], Math.floor(Date.now() / 1000) + 3600, 0xe0), "D398")
  assert.equal(history.count, 2)
  assert.equal(history.skipped, 3)
  assert.equal(history.latestPulse, undefined)
  assert.equal(history.rows.length, 0)
})
