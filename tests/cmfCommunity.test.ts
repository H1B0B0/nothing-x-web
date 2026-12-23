import { test } from "node:test"
import assert from "node:assert/strict"
import { workoutSnapshot } from "../src/device/cmf/measurements.ts"
import { reminderV2 } from "../src/device/cmf/records.ts"
import { Channel } from "../src/device/cmf/channel.ts"
import { History } from "../src/device/cmf/history.ts"
import { Session } from "../src/device/cmf/session.ts"

// D398 walking, cricket and pre-lock fixtures from CMF Watch Client's
// BleUnitTest.kt. See docs/research/watch-interop.md for the pinned reference.
test("D398 A078 keeps the big-endian counters independent of pulse acquisition", () => {
  const read = (hex: string) => workoutSnapshot(Uint8Array.from(Buffer.from(hex, "hex")))
  assert.deepEqual(read("450000000000110000000a0000000000000000"), {
    bpm: 69,
    kcal: 0,
    steps: 17,
    metres: 10,
  })
  assert.deepEqual(read("5d000200000000000000000000000000000000"), {
    bpm: 93,
    kcal: 2,
    steps: 0,
    metres: 0,
  })
  assert.deepEqual(read("0000000000000f000000000000000000000000"), {
    bpm: undefined,
    kcal: 0,
    steps: 15,
    metres: 0,
  })
  const bytes = new Uint8Array(32).fill(255)
  const b = bytes.subarray(8, 27)
  b[0] = 96
  assert.deepEqual(workoutSnapshot(b), { bpm: 96, kcal: undefined, steps: undefined, metres: undefined })
  b.set([96, 1, 2, 0, 1, 0, 1, 0, 1, 0, 2])
  assert.deepEqual(workoutSnapshot(b), { bpm: 96, kcal: 258, steps: 65537, metres: 65538 })
  assert.throws(() => workoutSnapshot(b.subarray(0, 18)))
})

test("D399 reminder V2 accepts a complete record with optional success prefix only", () => {
  const b = Buffer.alloc(20)
  b.set([1, 1, 30, 0])
  ;[43200, 50400, 30600, 69300].forEach((s, i) => b.writeUInt32LE(s, 4 + 4 * i))
  const expected = {
    enabled: true,
    quiet: true,
    minutes: 30,
    quietStart: "12:00",
    quietEnd: "14:00",
    start: "08:30",
    end: "19:15",
  }
  assert.deepEqual(reminderV2(b), expected)
  assert.deepEqual(reminderV2(Uint8Array.of(1, ...b)), expected)
  for (const data of [
    b.subarray(0, 11),
    b.subarray(0, 19),
    Uint8Array.of(0, ...b),
    Uint8Array.of(1, ...b, 0),
  ])
    assert.throws(() => reminderV2(data))
  for (const [i, n] of [
    [0, 2],
    [1, 2],
    [2, 0],
    [3, 80],
    [4, 1],
    [11, 1],
    [16, 59],
  ]) {
    const bad = Uint8Array.from(b)
    bad[i] = n
    assert.throws(() => reminderV2(bad))
  }
})

test("the v2 reminder decoder never enables an old write and workout listeners never send", async (t) => {
  const stub = t.mock.method(Channel.prototype, "request", async (family: number) =>
    family === 0x5c ? Uint8Array.of(90, 0) : new Uint8Array(20),
  )
  for (const id of ["D398", "D395", "D399"] as const) {
    const s = new Session({} as BluetoothRemoteGATTServer, id, () => {})
    const listen = () => s.listenWorkout(() => {})
    assert.throws(listen)
    await s.battery()
    if (id === "D398") {
      const release = listen()
      assert.throws(listen)
      await assert.rejects(s.workoutSnapshot())
      release()
      const stop = listen()
      release()
      assert.throws(listen)
      stop()
    } else assert.throws(listen)
    if (id === "D399")
      for (const setting of ["water", "standing"] as const) {
        const data = await s.read(setting)
        await assert.rejects(s.change(setting, data, true, "30"), /lecture seule/)
      }
    s.close()
    assert.throws(listen)
  }
  assert.deepEqual(
    stub.mock.calls.map((c) => c.arguments).filter((args) => args[0] !== 0x5c),
    [
      [0xffff, 0x90e1, 0xa0e1, Uint8Array.of(0), "read"],
      [0xffff, 0x90e0, 0xa0e0, Uint8Array.of(0), "read"],
    ],
  )
})

test("D395 short summaries retain timing and link separate pulse, without guessing at offsets 7..25", () => {
  const data = Buffer.alloc(32, 255)
  data.writeUInt32LE(1750000000, 0)
  data.writeUInt16LE(60, 4)
  data[6] = 2
  data.writeUInt32LE(1750000060, 26)
  data[30] = 1
  const history = new History()
  history.add({ family: 0x57, command: 1, body: Uint8Array.from(data) }, "D395")
  const pulse = Buffer.alloc(8)
  pulse.writeUInt32LE(1750000030)
  pulse.writeUInt32LE(105, 4)
  history.add({ family: 0xe0, command: 1, body: Uint8Array.from(pulse) }, "D395")
  const [row] = history.workouts
  assert.equal(row.duration, 60)
  assert.equal(row.sport, 2)
  assert.equal(row.start, 1750000000)
  assert.equal(row.end, 1750000060)
  for (const n of [row.steps, row.metres, row.bpm, row.kcal]) assert.equal(n, undefined)
  assert.deepEqual(row.pulse, { min: 105, max: 105, count: 1 })
  assert.deepEqual(row.points, [])
  assert.equal(history.latestPulse, undefined)
})
