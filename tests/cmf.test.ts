import { test } from "node:test"
import assert from "node:assert/strict"
import { importKey, frames, parseOwnerKey, Receiver, type Packet } from "../src/device/cmf/frames.ts"
import {
  alarms,
  changeAlarm,
  changeReminder,
  clock,
  goals,
  installed,
  promote,
  reminder,
  sports,
} from "../src/device/cmf/records.ts"
import { History } from "../src/device/cmf/history.ts"
import { Session } from "../src/device/cmf/session.ts"

test("CMF frames survive fragmentation, concatenation and reject out of order or incomplete data", async () => {
  assert.throws(() => parseOwnerKey("not a key"))
  const key = await importKey(parseOwnerKey("0x" + "10".repeat(16)))
  const packet = { family: 99, command: 1, body: Uint8Array.from({ length: 400 }, (_, i) => i) }
  const parts = await frames(key, packet)
  const reply = { family: 99, command: 3, body: new Uint8Array() }
  const ack = await frames(key, reply)
  assert.equal(ack[0].length, 11)
  const rx = new Receiver(),
    packets: Packet[] = []
  const bytes = Uint8Array.of(...parts.flatMap((p) => [...p]), ...ack[0])
  for (let i = 0; i < bytes.length; i += 23)
    await rx.push(bytes.slice(i, i + 23), key, (p) => packets.push(p))
  assert.deepEqual(packets, [packet, reply])
  await assert.rejects(new Receiver().push(parts[1], key, () => assert.fail()))
  const damaged = parts[0].slice()
  damaged[13] ^= 1
  await assert.rejects(new Receiver().push(damaged, key, () => assert.fail()))
})
test("clock requires an explicit recent observation with a bounded positive offset", () => {
  const start = new Date(2026, 1, 1, 12)
  const known = "2026-02-01T11:58:00"
  for (const time of [
    "",
    "2026-01-31T11:58:00",
    "2026-02-01T12:01:00",
    "2026-02-01T11:59:59",
    "2026-02-01T11:50:00",
  ])
    assert.throws(() => clock(time, start, true, start))
  assert.throws(() => clock(known, start, false, start))
  assert.throws(() => clock(known, start, true, new Date(+start + 91000)))
  assert.throws(() => clock(known, start, true, new Date(+start - 1)))
  const v = new DataView(clock(known, start, true, start).buffer)
  assert.equal(v.getInt32(0), +start / 1000)
  assert.equal(v.getInt32(4), -start.getTimezoneOffset() * 60000 || 0)
})
test("existing CMF records preserve hidden bytes, indexes, quiet hours and other slots", () => {
  const data = new Uint8Array(80)
  data.set([1, 1, 0x63, 0xff, 65], 4)
  data.set([2, 0, 0x21, 0x42, 66], 44)
  const changed = changeAlarm(data, 1, "23:59", true)
  assert.deepEqual(changed.slice(0, 40), data.slice(0, 40))
  assert.deepEqual(changed.slice(46), data.slice(46))
  assert.equal(alarms(changed)[1].seconds, 86340)
  assert.equal(alarms(changed)[1].enabled, true)
  assert.throws(() => changeAlarm(data, 0, "24:00", false))
  data[44] = 1
  assert.throws(() => alarms(data))
  for (const le of [true, false]) {
    const r = new Uint8Array(11)
    const v = new DataView(r.buffer)
    v.setUint16(1, 90, le)
    v.setUint32(3, 3600, le)
    const next = changeReminder(r, 30, true)
    assert.deepEqual(reminder(next), { enabled: true, minutes: 30, le })
    assert.deepEqual(next.slice(3), r.slice(3))
  }
  assert.throws(() => reminder(new Uint8Array(11)))
  assert.throws(() => goals(0, 9000, 500))
  assert.deepEqual([...goals(10000, 5000, 500)], [0, 0, 39, 16, 0, 0, 19, 136, 1, 244])
  assert.deepEqual([...promote(Uint8Array.of(5, 2, 7, 9, 0, 0), 2)], [5, 9, 2, 7, 0, 0])
  assert.throws(() => sports(Uint8Array.of(3, 1, 0, 2)))
  assert.throws(() => sports(Uint8Array.of(2, 2, 2)))
  assert.deepEqual(installed(Uint8Array.of(1, 0, 1, 7, 17, 1, 0, 0, 255, 255, 255, 255)).ids, [273])
  assert.throws(() => installed(Uint8Array.of(1, 1, 1, 7, 17, 1, 0, 0, 255, 255, 255, 255)))
})
test("watch history de-duplicates timestamps and excludes devices from other sessions", () => {
  const data = new History()
  const activity = { family: 86, command: 1, body: new Uint8Array(32) }
  new Uint32Array(activity.body.buffer).set([1750000000, 40, 22, 2800])
  for (let i = 0; i < 2; i++) data.add(activity, "D398")
  assert.throws(() => data.add(activity, "D395"))
  const sample = { family: 0x9d, command: 1, body: activity.body.slice(0, 8) }
  assert.throws(() => data.add(sample, "D399"))
  data.add(sample, "D398")
  data.add({ ...sample, body: sample.body.slice(1) }, "D398")
  assert.equal(data.count, 2)
  assert.equal(data.skipped, 1)
  assert.equal(data.rows[0].steps, 40)
  assert.equal(data.rows[0].kcal, 2.8)
  assert.equal(data.rows[0].metrics.stress?.sum, 40)
})
test("CMF sessions block controls before reading the battery and cancel ongoing setup", async () => {
  for (const id of ["D395", "D398", "D399"] as const) {
    const s = new Session({ connected: true } as BluetoothRemoteGATTServer, id, () => assert.fail())
    await assert.rejects(s.find())
    await assert.rejects(s.read("alarm"))
    const key = new Uint8Array(16).fill(17)
    const opening = s.open(key)
    s.close()
    await assert.rejects(opening)
    assert.ok(key.every((x) => x === 0))
  }
})
