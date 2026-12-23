import { test } from "node:test"
import assert from "node:assert/strict"
import type { History } from "../src/device/cmf/history.ts"
import { availableMetrics, daysCsv, sessionsCsv, trend } from "../src/device/cmf/reports.ts"
import { Tracks, workouts } from "../src/device/cmf/workouts.ts"

const rows: History["rows"] = [
  {
    date: "2025-03-31",
    steps: 0,
    metres: 0,
    kcal: 0,
    metrics: { hr: { min: 60, max: 90, count: 2, sum: 150 } },
  },
  { date: "2025-03-23", steps: 1000, metrics: {} },
  { date: "2025-03-29", steps: 500, metrics: { hr: { min: 70, max: 70, count: 1, sum: 70 } } },
  {
    date: "2025-03-27",
    sleepSeconds: 3600,
    sleep: [{ start: 1, end: 3601, totals: [1200, 1800, 600, 0] }],
    metrics: {},
  },
]
test("chart preserves calendar gaps and distinguishes actual zeroes from missing measurements", () => {
  assert.deepEqual(availableMetrics(rows), ["steps", "kcal", "metres", "sleep", "hr"])
  const week = trend(rows, "steps", 7)!
  assert.equal(week.mean, 250)
  assert.equal(week.count, 2)
  assert.equal(week.peak, 500)
  assert.equal(week.points[0].date, "2025-03-25")
  assert.deepEqual(week.points.slice(-2), [
    { date: "2025-03-30", value: undefined },
    { date: "2025-03-31", value: 0 },
  ])
  assert.equal(trend(rows, "steps", 30)?.mean, 500)
  assert.equal(trend(rows, "sleep", 7)?.mean, 60)
  assert.equal(trend(rows, "hr", 7)?.mean, 72.5)
  assert.equal(trend(rows, "oxygen", 7), undefined)
})
test("daily CSV contains one row per local day and no blank-to-zero conversion", () => {
  const [header, first, sleep, , latest] = daysCsv(rows).trim().split("\r\n")
  assert.equal(first.split(",")[0], "2025-03-23")
  assert.equal(header.split(",").length, latest.split(",").length)
  assert.equal(latest, "2025-03-31,0,0,0,,,,,,,,75,,,")
  assert.equal(sleep, "2025-03-27,,,,,,3600,1200,1800,600,0,,,,")
  assert.throws(() => daysCsv([{ date: "=CMD()", metrics: {} }]))
})
test("session CSV is whitelisted and never includes precise GPS fixes", () => {
  const body = new Uint8Array(16)
  const v = new DataView(body.buffer)
  const start = 1750000000
  v.setUint32(0, start, true)
  v.setUint32(4, start + 3600, true)
  v.setUint32(8, 3600, true)
  v.setUint8(12, 2)
  const gps = new Tracks()
  const point = new Uint8Array(12)
  const p = new DataView(point.buffer)
  p.setUint32(0, start, true)
  p.setInt32(4, 132345670, true)
  p.setInt32(8, 482345670, true)
  gps.add(point)
  const sessions = gps.match(workouts(0x160, body), new Map())
  assert.equal(sessions[0].points.length, 1)
  const csv = sessionsCsv(sessions)
  assert.doesNotMatch(csv, /13\.234567|48\.234567|lat|lon/)
  const [header, line] = csv.trim().split("\r\n")
  assert.equal(header.split(",").length, line.split(",").length)
  assert.ok(line.startsWith(new Date(start * 1000).toISOString() + ","))
})
