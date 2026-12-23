import { test } from "node:test"
import assert from "node:assert/strict"
import { records, heartRate } from "../src/device/watchData.ts"
import { summarize } from "../src/device/workout.ts"

test("SIG heart rate handles 8/16-bit values, contact loss and truncated RR intervals", () => {
  const hr = (...b: number[]) => heartRate(new DataView(Uint8Array.from(b).buffer))
  assert.equal(hr(0, 81), 81)
  assert.equal(hr(31, 2, 1, 1, 0, 10, 0), 258)
  for (const sample of [
    [4, 85],
    [16, 70, 2],
    [8, 60],
    [1, 60],
    [0, 0],
    [32, 86],
  ])
    assert.equal(hr(...sample), undefined)
})

test("D398 daily records use calories, reject bad lengths, duplicate times and unknown blocks", () => {
  const d = new DataView(new ArrayBuffer(64))
  for (let i = 0; i < 64; i += 32) {
    d.setUint32(i, 1700000000 + i, true)
    d.setUint32(i + 4, 412, true)
    d.setUint32(i + 8, 236, true)
    d.setUint32(i + 12, 16100, true)
  }
  assert.deepEqual(records("activity", d), {
    kind: "activity",
    start: 1700000000,
    end: 1700000032,
    steps: 824,
    metres: 472,
    kcal: 32.2,
  })
  assert.throws(() => records("activity", new DataView(d.buffer, 0, 63)))
  d.setUint32(32, 1700000000, true)
  assert.throws(() => records("activity", d))
  d.setUint32(32, 1700000400, true)
  d.setUint8(16, 1)
  assert.throws(() => records("activity", d))
})
test("sleep sessions reconcile durations and reject overlaps", () => {
  const d = new DataView(new ArrayBuffer(34))
  const t = 1700000000
  d.setUint32(0, t, true)
  d.setUint32(4, t + 720, true)
  for (let i = 0; i < 2; i++) {
    d.setUint16(8 + i * 2, 360, true)
    d.setUint32(18 + i * 8, t + i * 360, true)
    d.setUint16(22 + i * 8, 360, true)
    d.setUint16(24 + i * 8, i + 1, true)
  }
  assert.deepEqual(records("sleep", d), {
    kind: "sleep",
    start: t,
    end: t + 720,
    totals: [360, 360, 0, 0],
  })
  d.setUint32(26, t + 359, true)
  assert.throws(() => records("sleep", d))
  d.setUint32(26, t + 360, true)
  d.setUint16(8, 30, true)
  assert.throws(() => records("sleep", d))
})
test("resting pulse is a different size than automatic HR, oxygen and stress", () => {
  const d = new DataView(new ArrayBuffer(8))
  d.setUint32(0, 1700000000, true)
  d.setUint32(4, 100, true)
  assert.throws(() => records("stress", d))
  assert.throws(() => records("rest", d))
  assert.equal(records("rest", new DataView(d.buffer, 0, 5)).kind, "rest")
  assert.equal(records("oxygen", d).kind, "oxygen")
  d.setUint32(4, 127, true)
  assert.throws(() => records("oxygen", d))
  assert.equal(records("hr", d).kind, "hr")
})
test("GPX distance uses separate segments, handles date line and missing times", () => {
  const p = { lat: 0, lon: 179.99, time: 1000, hr: 88 }
  const a = summarize([
    [p, { lat: 0, lon: -179.99, time: 5000, hr: 98 }],
    [
      { ...p, lon: 3 },
      { ...p, lon: 3.01, time: 8000 },
    ],
  ])
  assert.equal(a.seconds, 11)
  assert.equal(Math.round(a.metres), 3336)
  assert.equal(a.route.split("M").length, 3)
  assert.equal(summarize([[p, { lat: 1, lon: 3 }]]).seconds, undefined)
  assert.throws(() => summarize([[p, { lat: 91, lon: 3 }]]))
})
