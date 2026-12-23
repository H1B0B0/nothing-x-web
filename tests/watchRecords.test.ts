import test from "node:test"
import assert from "node:assert/strict"
import { watchHeader, alarmRecord, targetRecord, reminderRecord } from "../scripts/research/watch.ts"

test("F5 frame header offsets, length and fragment bounds", () => {
  const frame = Uint8Array.of(0xf5, 0, 3, 0, 0x63, 0, 2, 0, 1, 0, 2, 0, 0, 0)
  assert.deepEqual(watchHeader(frame), { length: 3, family: 99, count: 2, index: 1, command: 2 })
  assert.equal(watchHeader(frame.subarray(0, 10)), undefined)
  assert.equal(watchHeader(frame.subarray(0, 13)), undefined)
  for (const i of [0, 3]) {
    frame[8] = i
    assert.equal(watchHeader(frame), undefined)
  }
})

test("D398 alarm fields are independent of the frame header and preserve flags", () => {
  const alarm = new Uint8Array(42).subarray(2)
  alarm.set([0, 0, 0xbd, 0xd8, 2, 1, 0x15, 0])
  alarm.set(new TextEncoder().encode("Réveil"), 8)
  assert.deepEqual(alarmRecord(alarm), {
    seconds: 48600,
    index: 2,
    enabled: true,
    repeat: 21,
    flags: 0,
    name: "Réveil",
  })
  assert.equal(alarmRecord(alarm.subarray(1)), undefined)
  alarm[8] = 255
  assert.equal(alarmRecord(alarm), undefined)
  alarm[8] = 65
  alarm[1] = 2
  assert.equal(alarmRecord(alarm), undefined)
})

test("D398 reminder intervals use little endian, activity goals use big endian", () => {
  const reminder = Uint8Array.of(1, 90, 0, 0, 0x40, 1, 0, 0x80, 0x70, 0, 0)
  assert.deepEqual(reminderRecord(reminder), {
    enabled: true,
    intervalMinutes: 90,
    quietStart: 81920,
    quietEnd: 28800,
  })
  assert.equal(reminderRecord(reminder.subarray(1)), undefined)
  const goals = Uint8Array.of(0, 0, 0x27, 0x10, 0, 0, 0x1f, 0x40, 1, 0xf4)
  assert.deepEqual(targetRecord(goals), { steps: 10000, metres: 8000, kcal: 500 })
  assert.equal(targetRecord(goals.subarray(1)), undefined)
})
