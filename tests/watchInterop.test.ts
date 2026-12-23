import assert from "node:assert/strict"
import test from "node:test"
import { History } from "../src/device/cmf/history.ts"

// Independently packed payloads, with no device, transport or app encoder.
// Source versions and limits are in docs/research/watch-interop.md.
const time = 1735733100

function packet(family: number, hex: string, command = 1) {
  const packed = hex.replaceAll(" ", "")
  assert.match(packed, /^(?:[0-9a-f]{2})+$/)
  return { family, command, body: Uint8Array.from(Buffer.from(packed, "hex")) }
}

test("D395 · Gadgetbridge counters, oxygen and ordinary heart rate use separate records", () => {
  const h = new History()
  h.add(packet(0x56, "6c2f7567 94050000 10040000 cca60000 00000000000000000000000000000000"), "D395")
  h.add(packet(0x53, "6c2f7567 52000000 672f7567 4c000000"), "D395")
  h.add(packet(0x55, "6c2f7567 62000000"), "D395")

  assert.equal(h.skipped, 0)
  assert.equal(h.count, 4)
  assert.equal(h.rows[0].steps, 1428)
  assert.equal(h.rows[0].kcal, undefined)
  assert.deepEqual(h.latestPulse, { time, bpm: 82 })
  assert.deepEqual(h.rows[0].metrics.hr, { min: 76, max: 82, sum: 158, count: 2 })
  assert.deepEqual(h.rows[0].metrics.oxygen, { min: 98, max: 98, sum: 98, count: 1 })
})

test("D398 · CMF Watch Client activity layouts distinguish metres from calorie units", () => {
  const known = new History()
  known.add(packet(0x56, "6c2f7567 e8030000 f8020000 409c0000 00000000000000000000000000000000"), "D398")
  assert.equal(known.rows[0].metres, 760)
  assert.equal(known.rows[0].kcal, 40)

  const variant = new History()
  variant.add(
    packet(0x56, "6c2f7567 b9010000 20010000 1f000000 02000000 000000000000000000000000"),
    "D398",
  )
  assert.equal(variant.skipped, 0)
  assert.equal(variant.rows[0].steps, 441)
  assert.equal(variant.rows[0].metres, 288)
  assert.equal(variant.rows[0].standing, 2)
  // 31 could be whole kcal. The frame carries no explicit unit.
  assert.equal(variant.rows[0].kcal, undefined)
})

test("D398 · the four sleep stages reconcile with the header and exclude awake time", () => {
  const h = new History()
  const night = packet(
    0x58,
    "6c2f7567 74367567 2c01 8403 e001 7800 0000 " +
      "6c2f7567 2c01 0100 98307567 8403 0200 1c347567 e001 0300 fc357567 7800 0400",
  )
  h.add(night, "D398")
  assert.equal(h.skipped, 0)
  assert.equal(h.rows[0].sleepSeconds, 1680)
  assert.deepEqual(h.rows[0].sleep, [
    {
      start: time,
      end: time + 1800,
      totals: [300, 900, 480, 120],
      phases: [
        { start: time, seconds: 300, stage: 1 },
        { start: time + 300, seconds: 900, stage: 2 },
        { start: time + 1200, seconds: 480, stage: 3 },
        { start: time + 1680, seconds: 120, stage: 4 },
      ],
    },
  ])

  const truncated = new History()
  truncated.add({ ...night, body: night.body.slice(0, -8) }, "D398")
  assert.equal(truncated.skipped, 1)
  assert.equal(truncated.rows.length, 0)
})

test("D398 · CMF Watch Client outdoor run keeps pace, training load and all five zones", () => {
  const h = new History()
  h.add(
    packet(
      0x57,
      "6c2f7567 0807 02 94 3601 9a100000 ec130000 60010000 00000000 74367567 0100 " +
        "4000 4001 8c00 d002 0300 0700 0c00 0600 0200 401f0000",
    ),
    "D398",
  )
  assert.equal(h.skipped, 0)
  const [run] = h.workouts
  assert.equal(run.start, time)
  assert.equal(run.duration, 1800)
  assert.equal(run.sport, 2)
  assert.equal(run.bpm, 148)
  assert.equal(run.kcal, 310)
  assert.equal(run.steps, 4250)
  assert.equal(run.metres, 5100)
  assert.equal(run.averagePace, 352)
  assert.equal(run.extra?.load, 64)
  assert.equal(run.extra?.aerobic, 3.2)
  assert.equal(run.extra?.anaerobic, 1.4)
  assert.equal(run.extra?.recovery, 720)
  assert.deepEqual(run.extra?.zones, [3, 7, 12, 6, 2])
})

test("D399 · CMF Watch Utils activity and resting pulse stay separate up to the six-record boundary", () => {
  const h = new History()
  h.add(packet(0xda, "6c2f7567 39"), "D399")
  const counters = "e1100000 ea0b0000 ea00 f601 03 fd02 00000000000000000000000000"
  const batch = ["67", "68", "69", "6a", "6b", "6c"].map((low) => low + "2f7567 " + counters).join(" ")
  h.add(packet(0x56, batch), "D399")
  h.add(packet(0xffff, "01" + "00".repeat(33), 0xa0c1), "D399")

  assert.equal(h.skipped, 0)
  assert.equal(h.count, 7)
  const [day] = h.rows
  assert.equal(day.activityTime, time)
  assert.equal(day.steps, 4321)
  assert.equal(day.metres, 3050)
  assert.equal(day.kcal, 234)
  assert.equal(day.standing, 3)
  assert.equal(day.total, 765)
  assert.equal(day.metrics.rest?.sum, 57)
  assert.equal(h.latestPulse, undefined)
  assert.equal(h.coachEntries, 0)

  h.add(packet(0x56, batch + " 6d2f7567 " + counters), "D399")
  assert.equal(h.skipped, 1)
  assert.equal(h.count, 7)
  assert.equal(h.rows[0].activityTime, time)
})

test("D399 · V3 cycling example never treats a speed field as steps", () => {
  const h = new History()
  const ride = packet(
    0x160,
    "6c2f7567 293b7567 bd0b0000 05 56 8a00 0100 0c00 d200 3200 b400 " +
      "0100 0200 0300 0000 0000 401f0000 0000 02 86920000 485d0000",
  )
  h.add(ride, "D399")
  assert.equal(h.skipped, 0)
  const [cycling] = h.workouts
  assert.equal(cycling.start, time)
  assert.equal(cycling.duration, 3005)
  assert.equal(cycling.sport, 5)
  assert.equal(cycling.kcal, 138)
  assert.equal(cycling.bpm, 86)
  assert.equal(cycling.steps, undefined)
  assert.equal(cycling.averagePace, undefined)
  assert.equal(cycling.metres, 23880)
  assert.equal(cycling.extra?.load, 12)
  assert.equal(cycling.extra?.recovery, 180)
  assert.deepEqual(cycling.extra?.zones, [1, 2, 3, 0, 0])
})
