import test from "node:test"
import assert from "node:assert/strict"
import { History } from "../src/device/cmf/history.ts"
import { Session } from "../src/device/cmf/session.ts"
import { Channel } from "../src/device/cmf/channel.ts"
import { vitality, coachCount, heartInterval } from "../src/device/cmf/measurements.ts"
import { workouts } from "../src/device/cmf/workouts.ts"
const start = 1750000000
function packet(family: number, size: number) {
  const body = new Uint8Array(size)
  const v = new DataView(body.buffer)
  v.setUint32(0, start, true)
  return { body, v, family, command: 1 }
}
for (const model of ["D395", "D398", "D399"] as const) {
  test(model + " selects the newest ordinary pulse across batches, never workout or rest", () => {
    const h = new History()
    const sport = packet(0xe0, 8)
    sport.v.setUint32(4, 150, true)
    const rest = packet(0xda, 5)
    rest.body[4] = 62
    h.add(sport, model)
    h.add(rest, model)
    assert.equal(h.latestPulse, undefined)
    const samples = packet(0x53, 16)
    samples.v.setUint32(0, start - 60, true)
    samples.v.setUint32(4, 92, true)
    samples.v.setUint32(8, start - 120, true)
    samples.v.setUint32(12, 72, true)
    h.add(samples, model)
    assert.deepEqual(h.latestPulse, { time: start - 60, bpm: 92 })
    const newer = packet(0x53, 8)
    newer.v.setUint32(0, start - 30, true)
    newer.v.setUint32(4, 85, true)
    h.add(newer, model)
    h.add(samples, model)
    assert.deepEqual(h.latestPulse, { time: start - 30, bpm: 85 })
    assert.deepEqual(h.rows[0].pulse, [
      { time: start - 120, bpm: 72 },
      { time: start - 60, bpm: 92 },
      { time: start - 30, bpm: 85 },
    ])
    assert.equal(h.count, 5)
    assert.equal(h.skipped, 0)
  })
}
test("invalid or future 0053 records affect neither the latest pulse nor the daily mean", () => {
  const h = new History()
  const b = packet(0x53, 8)
  b.v.setUint32(4, 80, true)
  h.add(b, "D398")
  for (const bpm of [0, 29, 241, 255, 0x1004e]) {
    b.v.setUint32(0, start + 1, true)
    b.v.setUint32(4, bpm, true)
    h.add(b, "D398")
  }
  b.v.setUint32(0, Math.floor(Date.now() / 1000) + 3600, true)
  b.v.setUint32(4, 92, true)
  h.add(b, "D398")
  h.add(packet(0x53, 7), "D398")
  assert.equal(h.skipped, 7)
  assert.equal(h.count, 1)
  assert.deepEqual(h.latestPulse, { time: start, bpm: 80 })
  assert.deepEqual(h.rows[0].metrics.hr, { sum: 80, min: 80, max: 80, count: 1 })
})
test("D399 day counters preserve active calories independently from time and total", () => {
  const h = new History()
  const b = packet(0x56, 64)
  b.v.setUint32(4, 1234, true)
  b.v.setUint32(8, 951, true)
  b.v.setUint16(12, 85, true)
  b.v.setUint16(14, 500, true)
  b.body[16] = 4
  b.v.setUint16(17, 579, true)
  b.v.setUint32(32, start - 30, true)
  b.v.setUint32(36, 1200, true)
  h.add(b, "D399")
  h.add(b, "D399")
  assert.equal(h.count, 2)
  const [first] = h.rows
  assert.equal(first.steps, 1234)
  assert.equal(first.metres, 951)
  assert.equal(first.kcal, 85)
  assert.equal(first.total, 579)
  assert.equal(first.standing, 4)
  b.body[19] = 3
  h.add(b, "D399")
  assert.equal(h.skipped, 1)
})
test("Watch Pro reads a step snapshot without inferring calorie units", () => {
  const h = new History()
  const b = packet(0x56, 32)
  b.v.setUint32(4, 543, true)
  b.v.setUint32(12, 22000, true)
  h.add(b, "D395")
  assert.equal(h.rows[0].steps, 543)
  assert.equal(h.rows[0].kcal, undefined)
  b.v.setUint32(4, 0xffffffff, true)
  h.add(b, "D395")
  assert.equal(h.skipped, 1)
})
test("D399 accepts only compatible eight-byte stress records and skips malformed batches", () => {
  const h = new History()
  const b = packet(0x9d, 24)
  new Uint32Array(b.body.buffer).set([start, 27, start + 30, 33, start + 100, 500])
  h.add(b, "D399")
  h.add(packet(0x9d, 9), "D399")
  assert.deepEqual(h.rows[0].metrics.stress, { sum: 60, count: 2, min: 27, max: 33 })
  assert.equal(h.skipped, 2)
})
test("compact and expanded activity scores validate level duration and maximum score", () => {
  const b = new Uint8Array(27),
    v = new DataView(b.buffer)
  b[0] = 1
  v.setUint32(1, start, true)
  v.setUint32(5, 98000, true)
  v.setUint32(9, 24000, true)
  v.setUint16(21, 90, true)
  assert.equal(vitality(b.slice(0, 9)).score, 98)
  assert.deepEqual(vitality(b).levels?.[0], { points: 24, minutes: 90 })
  assert.throws(() => vitality(b.slice(0, -1)))
  v.setUint16(23, 1400, true)
  assert.throws(() => vitality(b))
  v.setUint32(5, 1000001, true)
  assert.throws(() => vitality(b.slice(0, 9)))
})
test("coach records only expose the exact entry count", () => {
  const b = new Uint8Array(48)
  b[0] = 1
  b[33] = 2
  assert.equal(coachCount(b), 2)
  assert.throws(() => coachCount(b.slice(1)))
  assert.throws(() => coachCount(b.slice(0, -1)))
  const h = new History()
  h.add({ family: 65535, command: 0xa0c1, body: b }, "D399")
  assert.equal(h.coachEntries, 2)
})
test("counted V3 workouts bind HR within boundaries separately from manual HR", () => {
  const b = packet(0x160, 55)
  new Uint32Array(b.body.buffer, 0, 3).set([start, start + 600, 590])
  b.body.set([2, 110, 85, 0, 1], 12)
  b.v.setUint16(18, 88, true)
  b.v.setUint16(20, 130, true)
  b.v.setUint16(26, 3, true)
  b.body[42] = 3
  b.v.setUint32(43, 1600, true)
  b.v.setUint32(47, 1500, true)
  b.v.setUint32(51, 400, true)
  const h = new History()
  const hr = packet(0xe0, 24)
  new Uint32Array(hr.body.buffer).set([start, 120, start + 33, 156, start + 606, 100])
  h.add(hr, "D399")
  h.add(b, "D399")
  const [rec] = h.workouts
  assert.equal(rec.averagePace, 400)
  assert.equal(rec.steps, 1600)
  assert.equal(rec.metres, 1500)
  assert.equal(rec.extra?.load, 88)
  assert.equal(rec.extra?.aerobic, 1.3)
  assert.equal(rec.extra?.score, undefined)
  assert.deepEqual(rec.pulse, { min: 120, max: 156, count: 2 })
  assert.equal(h.rows.length, 0)
  b.body[42] = 4
  assert.throws(() => workouts(0x160, b.body))
})
test("overlapping sleep records never inflate the daily total", () => {
  const h = new History(),
    b = packet(0x58, 26)
  b.v.setUint32(4, start + 900, true)
  b.v.setUint16(8, 720, true)
  b.v.setUint32(18, start + 90, true)
  b.v.setUint16(22, 720, true)
  b.v.setUint16(24, 1, true)
  h.add(b, "D399")
  b.v.setUint32(0, start + 60, true)
  h.add(b, "D399")
  assert.equal(h.skipped, 1)
  assert.equal(h.rows[0].sleepSeconds, 720)
  assert.deepEqual(h.rows[0].sleep?.[0].totals, [720, 0, 0, 0])
})
test("D399 pulse interval reads seconds little-endian from a matching A08C", () => {
  const b = Uint8Array.of(1, 1, 44, 1, 0, 0, 0, 0, 0, 0)
  assert.equal(heartInterval(b), 5)
  assert.equal(heartInterval(b.subarray(0, 6)), 5)
  for (const body of [
    b.subarray(0, 5),
    b.subarray(0, 9),
    Uint8Array.of(0, 1, 60, 0, 0, 0),
    Uint8Array.of(1, 2, 60, 0, 0, 0),
    Uint8Array.of(1, 1, 0, 0, 0, 0),
    Uint8Array.of(1, 1, 0, 0, 1, 44),
    Uint8Array.of(1, 1, 61, 0, 0, 0),
  ])
    assert.throws(() => heartInterval(body))
  b[8] = 1
  assert.throws(() => heartInterval(b))
})
test("pulse interval only queries a ready D399 and never sends an update", async (t) => {
  const query = t.mock.method(Channel.prototype, "request", async (family: number) => {
    return family === 0x5c ? Uint8Array.of(50, 0) : Uint8Array.of(1, 1, 88, 2, 0, 0)
  })
  for (const id of ["D395", "D398", "D399"] as const) {
    const session = new Session({} as BluetoothRemoteGATTServer, id, () => {})
    await assert.rejects(session.heartInterval())
    await session.battery()
    if (id === "D399") assert.equal(await session.heartInterval(), 10)
    else await assert.rejects(session.heartInterval())
  }
  assert.deepEqual(
    query.mock.calls.map((c) => c.arguments),
    [
      [0x5c, 1, 1],
      [0x5c, 1, 1],
      [0x5c, 2, 1],
      [0xffff, 0x908c, 0xa08c, Uint8Array.of(0, 1), "read"],
    ],
  )
})
test("only a ready D399 requests advanced sleep monitoring with a single zero", async (t) => {
  let reply = Uint8Array.of(1, 1)
  const query = t.mock.method(Channel.prototype, "request", async (family: number) =>
    family === 0x5c ? Uint8Array.of(70, 0) : reply,
  )
  for (const id of ["D395", "D398", "D399"] as const) {
    const session = new Session({} as BluetoothRemoteGATTServer, id, () => {})
    await assert.rejects(session.advancedSleep())
    await session.battery()
    if (id !== "D399") {
      await assert.rejects(session.advancedSleep())
      continue
    }
    assert.equal(await session.advancedSleep(), true)
    reply = Uint8Array.of(1, 0)
    assert.equal(await session.advancedSleep(), false)
    for (const data of [[0, 1], [1], [1, 2], [1, 1, 1], []]) {
      reply = Uint8Array.from(data)
      await assert.rejects(session.advancedSleep())
    }
  }
  const reads = query.mock.calls.map((c) => c.arguments).filter((args) => args[0] !== 0x5c)
  assert.equal(reads.length, 7)
  for (const args of reads) assert.deepEqual(args, [0xffff, 0x9096, 0xa096, Uint8Array.of(0), "read"])
})
test("automatic monitoring reads match each sensor, reject stale replies and use no setter", async (t) => {
  let reply = Uint8Array.of(1, 1)
  const query = t.mock.method(Channel.prototype, "request", async (family: number) =>
    family === 0x5c ? Uint8Array.of(70, 0) : reply,
  )
  for (const id of ["D395", "D398", "D399"] as const) {
    const session = new Session({} as BluetoothRemoteGATTServer, id, () => {})
    await assert.rejects(session.monitoring("oxygen"))
    await session.battery()
    for (const [sensor, code] of [
      ["pulse", 1],
      ["oxygen", 2],
      ["stress", 4],
    ] as const) {
      reply = Uint8Array.of(code, 1)
      assert.equal(await session.monitoring(sensor), true)
      reply = Uint8Array.of(code, 0)
      assert.equal(await session.monitoring(sensor), false)
      for (const data of [[3, 1], [code], [code, 2], [code, 1, 1], []]) {
        reply = Uint8Array.from(data)
        await assert.rejects(session.monitoring(sensor))
      }
      for (const call of query.mock.calls.slice(-7))
        assert.deepEqual(call.arguments, [0x9b, 2, 1, Uint8Array.of(code), "read"])
    }
  }
})
test("Watch 3 Pro handles trickle charge and full while keeping unknown states invalid", async (t) => {
  let state = 2
  t.mock.method(Channel.prototype, "request", async () => Uint8Array.of(97, state))
  for (const id of ["D395", "D398"] as const) {
    const session = new Session({} as BluetoothRemoteGATTServer, id, () => {})
    await assert.rejects(session.battery())
  }
  const session = new Session({} as BluetoothRemoteGATTServer, "D399", () => {})
  assert.deepEqual(await session.battery(), { level: 97, charging: true })
  state = 3
  assert.deepEqual(await session.battery(), { level: 97, charging: false })
  state = 4
  await assert.rejects(session.battery())
})
