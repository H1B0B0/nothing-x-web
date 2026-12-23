import { crc32 } from "node:zlib"
import { test } from "node:test"
import assert from "node:assert/strict"
import {
  contacts,
  editContact,
  quickReplies,
  editReply,
  profile,
  message,
  widgets,
} from "../src/device/cmf/personal.ts"
import { weather, type Forecast } from "../src/device/cmf/weather.ts"
import { workouts } from "../src/device/cmf/workouts.ts"
import { History } from "../src/device/cmf/history.ts"
import { photoHeader, photoChunks, uploadPhoto } from "../src/device/cmf/photo.ts"
import { importKey, frames, Receiver, type Bytes } from "../src/device/cmf/frames.ts"
import { decode, update, queries, demo } from "../src/device/settings.ts"
import { photoDial } from "../src/device/dial.ts"
const of = Uint8Array.of.bind(Uint8Array)
test("contacts are bounded by encoded size and preserve all other records", () => {
  const a = editContact(new Uint8Array(), 0, { name: "Élise", number: "+33 1234" })
  const b = editContact(a, 1, { name: "B", number: "012345" })
  assert.equal(contacts(a)[0].name, "Élise")
  assert.equal(b.length, 114)
  assert.deepEqual(b.slice(0, 57), a)
  assert.deepEqual(editContact(b, 1, null), a)
  assert.throws(() => editContact(a, 1, { name: "C", number: "+331234" }))
  assert.throws(() => editContact(a, 0, null))
  assert.throws(() => contacts(b.subarray(1)))
  assert.throws(() => editContact(a, 0, { name: "中".repeat(11), number: "1234" }))
  assert.throws(() => editContact(a, 1, { name: "X", number: "1*23#" }))
  b[31] = 5
  assert.throws(() => contacts(b))
})
test("quick replies preserve the order and identifiers and reject bad lengths", () => {
  const list = of(2, 2, 14, 1, 0, 65, 21, 2, 0, 79, 75)
  const next = editReply(list, 0, "À bientôt")
  assert.deepEqual(
    quickReplies(next).map(({ id, msg }) => [id, msg]),
    [
      [14, "À bientôt"],
      [21, "OK"],
    ],
  )
  assert.equal(next[3], 11)
  assert.throws(() => quickReplies(list.slice(0, -1)))
  assert.throws(() => quickReplies(of(2, 2, 7, 1, 0, 65, 7, 1, 0, 65)))
  assert.throws(() => quickReplies(of(1, 2, 14, 1, 0, 65)))
  assert.throws(() => editReply(list, 1, "\u202e"))
})
test("personal values and the notification header use bounded unsigned fields", () => {
  assert.deepEqual([...profile(172, 73, 31, 1)], [172, 73, 31, 1])
  assert.throws(() => profile(270, 50, 23, 1))
  assert.throws(() => profile(173, 60, 150, 0))
  assert.throws(() => profile(173, 60, 20, 2))
  const note = message("Œ", "ok", 1800000000000)
  assert.equal(note[6], 2)
  assert.equal(new DataView(note.buffer).getUint32(2), 1800000000)
  assert.equal(new TextDecoder().decode(note.slice(7)), "Œok")
  assert.throws(() => message("À".repeat(11), "abc", 1000))
})
test("D398 home tiles reject unknown assemblies and invalid sport bindings", () => {
  const b = of(1, 0, 2, 1, 2, 93, 0, 97, 0, 1, 3, 92, 0, 4, 0, 90, 2)
  assert.deepEqual(widgets(b)[1][2], { id: 90, name: "Sport", sport: 2 })
  assert.throws(() => widgets(b.slice(0, -1)))
  assert.throws(() => widgets(of(1, 0, 1, 1, 1, 64, 0)))
  assert.throws(() => widgets(of(1, 0, 1, 1, 1, 92, 1)))
})
const midnight = 1750032000
function fixture(): Forecast {
  const days = Array.from({ length: 7 }, (_, i) => midnight + 86400 * i)
  const hours = Array.from({ length: 48 }, (_, i) => midnight + 3600 * i)
  return {
    current: {
      time: midnight + 9 * 3600,
      weather_code: 1,
      temperature_2m: 23,
      relative_humidity_2m: 55,
    },
    daily: {
      time: days,
      weather_code: days.map(() => 2),
      temperature_2m_max: days.map(() => 27),
      temperature_2m_min: days.map(() => 10),
      sunrise: days.map((n) => n + 6 * 3600),
      sunset: days.map((n) => n + 19 * 3600),
    },
    hourly: { time: hours, weather_code: hours.map(() => 0), temperature_2m: hours.map((_, i) => i) },
  }
}
test("weather has seven days, next 24 hours, UTF-8 bounded labels and model-specific solar records", () => {
  const data = fixture(),
    now = 1000 * data.current.time
  for (const id of ["D395", "D398", "D399"] as const) {
    const packet = weather(id, "É".repeat(15) + "日", data, now)
    assert.equal(packet.length, id === "D395" ? 141 : 199)
    assert.deepEqual([...packet.slice(0, 5)], [26, 123, 127, 110, 55])
    assert.deepEqual([...packet.slice(63, 65)], [110, 1])
    assert.equal(packet[64 + 18], 23)
    assert.equal(
      new TextDecoder("utf-8", { fatal: true }).decode(packet.slice(111, 141)),
      "É".repeat(15),
    )
    if (id !== "D395")
      assert.equal(new DataView(packet.buffer).getUint32(143, true), data.daily.sunrise[0])
    assert.throws(() => weather(id, "X", data, now + 6000000))
  }
  data.hourly.time[12]++
  assert.throws(() => weather("D398", "X", data, now))
})
test("workout formats use different offsets, validate timestamps and avoid counting steps twice", () => {
  const b = new Uint8Array(54),
    v = new DataView(b.buffer)
  v.setUint32(0, midnight, true)
  v.setUint16(4, 720, true)
  b.set([2, 134], 6)
  v.setUint16(8, 124, true)
  v.setUint32(10, 1800, true)
  v.setUint32(14, 1500, true)
  v.setUint32(26, midnight + 760, true)
  v.setUint16(32, 42, true)
  v.setUint16(34, 150, true)
  v.setUint16(40, 5, true)
  v.setUint32(50, 56200, true)
  const [rec] = workouts(0x57, b)
  assert.equal(rec.extra?.load, 42)
  assert.equal(rec.extra?.score, 56.2)
  assert.equal(rec.extra?.aerobic, 1.5)
  assert.equal(workouts(0x57, b.slice(0, 32))[0].extra, undefined)
  const history = new History()
  for (let i = 0; i < 2; i++) history.add({ family: 0x57, command: 1, body: b }, "D398")
  assert.equal(history.workouts.length, 1)
  assert.equal(history.rows.length, 0)
  const modern = new Uint8Array(56)
  new Uint32Array(modern.buffer).set([midnight, midnight + 4000, 3000])
  modern.set([1, 111, 12, 0], 12)
  assert.equal(workouts(0x160, modern)[0].duration, 3000)
  assert.equal(workouts(0x160, modern)[0].extra, undefined)
  assert.throws(() => workouts(0x57, modern))
  assert.throws(() => workouts(0x57, b.slice(1)))
  v.setUint32(26, midnight, true)
  assert.throws(() => workouts(0x57, b))
})
test("standby and B192 detail enhancement write only after compatible reports", () => {
  for (const id of ["B175", "B186"] as const) {
    assert.ok(queries(id).includes(0xc011))
    const read = (...data: number[]) => decode({ command: 0x4011, id: 1, data: of(...data) }, {}, id)
    assert.deepEqual(update(id, read(1, 60, 0), { standbyDelay: 120 }).write, [0xf00b, [1, 120, 0]])
    for (const state of [read(2, 60, 0), read(0, 60, 1), read(1, 30), read(1, 15, 0), {}])
      assert.throws(() => update(id, state, { standbyDelay: 60 }))
    assert.throws(() => update(id, read(1, 30, 0), { standbyDelay: 45 }))
  }
  assert.ok(!queries("B173").includes(0xc011))
  const s = demo("B192")
  assert.deepEqual(update("B192", s, { detail: 3 }).write, [0xf069, [1, 2]])
  assert.throws(() => update("B192", { ...s, studio: 1 }, { detail: 1 }))
  assert.deepEqual(decode({ command: 0x4069, id: 1, data: of(1, 3) }, {}, "B192"), {})
})
test("photo framing rejects holes, overlapping offsets and excess length", () => {
  const data = new Uint8Array(256)
  assert.equal(photoHeader(256, 0).length, 28)
  assert.throws(() => photoHeader(100, 5))
  assert.throws(() => photoChunks(data, 0, of(0, 0, 0, 1, 0, 0, 0, 2, 0)))
  assert.throws(() => photoChunks(data, 0, of(0, 0, 0, 0, 0, 0, 1, 1, 0)))
  assert.throws(() => photoChunks(data, 0, of(0, 0, 0, 0, 0, 0, 0, 0, 0)))
})
test("D398 transfer follows watch demand over the separate service and sends the exact image", async () => {
  const key = await importKey(new Uint8Array(16).fill(42))
  const rx = Object.assign(new EventTarget(), {
    value: new DataView(new ArrayBuffer(0)),
    properties: { notify: true },
    startNotifications: async () => {},
    stopNotifications: async () => {},
  })
  const image = (n: number) =>
    ({ width: n, height: n, data: new Uint8ClampedArray(n * n * 4).fill(200) }) as ImageData
  const full = image(466),
    thumb = image(270),
    expected = photoDial("D398", full, thumb)
  let cursor = 0,
    ended = false
  async function emit(command: number, body: Bytes) {
    const [frame] = await frames(key, { command, body, family: 0xffff })
    rx.value = new DataView(frame.buffer)
    rx.dispatchEvent(new Event("characteristicvaluechanged"))
  }
  async function demand() {
    if (cursor === expected.length) return emit(0xa065, of(1))
    const query = new Uint8Array(9)
    new DataView(query.buffer).setUint32(0, cursor)
    new DataView(query.buffer).setUint32(4, Math.min(expected.length - cursor, 8192))
    await emit(0xa064, query)
  }
  const tx = {
    properties: { write: true },
    writeValueWithResponse: async (chunk: Bytes) => {
      const view = new DataView(chunk.buffer)
      if (view.getUint16(9) === 0x9064) {
        assert.equal(view.getUint16(1), chunk.length - 11)
        assert.ok(chunk.length <= 175)
        const part = chunk.slice(11, -4)
        assert.equal(view.getUint32(chunk.length - 4, true), crc32(part))
        assert.deepEqual(part, expected.slice(cursor, cursor + part.length))
        cursor += part.length
        if (view.getUint16(5) === view.getUint16(7)) await demand()
        return
      }
      const packets: { command: number; body: Bytes }[] = []
      await new Receiver().push(chunk, key, (p) => packets.push(p))
      const { command, body } = packets[0]
      if (command === 0x8052) return emit(0x52, of(1))
      if (command === 0x9063) {
        assert.equal(new DataView(body.buffer).getUint32(1), expected.length)
        await emit(0xa063, of(1))
        return demand()
      }
      assert.equal(command, 0x9065)
      ended = true
    },
  }
  const server = {
    connected: true,
    getPrimaryService: async () => ({
      getCharacteristic: async (id: string) => (id.endsWith("2") ? rx : tx),
    }),
  } as unknown as BluetoothRemoteGATTServer
  await uploadPhoto(server, key, new AbortController().signal, full, thumb, 0, () => {})
  assert.equal(cursor, expected.length)
  assert.ok(ended)
})

import { alarms, changeAlarm, quietHours, changeReminder } from "../src/device/cmf/records.ts"
import { gpx } from "../src/device/cmf/workouts.ts"
test("alarm labels preserve flags and other slots, reminders support both byte orders", () => {
  const a = new Uint8Array(80)
  a.set([3, 1, 7, 9], 4)
  a.set([2, 0, 1, 5], 44)
  const b = changeAlarm(a, 0, "08:30", true, "Réveil")
  assert.equal(alarms(b)[0].name, "Réveil")
  assert.deepEqual(b.slice(4, 8), a.slice(4, 8))
  assert.deepEqual(b.slice(40), a.slice(40))
  assert.throws(() => changeAlarm(a, 0, "08:30", true, "é".repeat(17)))
  a[17] = 99
  assert.throws(() => changeAlarm(a, 0, "08:30", true, "Été"))
  for (const le of [true, false]) {
    const bytes = new Uint8Array(11)
    new DataView(bytes.buffer).setUint16(1, 10, le)
    assert.deepEqual(quietHours(changeReminder(bytes, 20, true, ["22:00", "06:30"])), ["22:00", "06:30"])
    assert.throws(() => changeReminder(bytes, 30, false, ["25:00", "00:00"]))
  }
})
test("GPS export is opt-in and bounded by workout times, gaps and signed coordinates", () => {
  const b = new Uint8Array(88),
    v = new DataView(b.buffer)
  v.setUint32(0, midnight, true)
  v.setUint32(4, midnight + 300, true)
  v.setUint32(8, 300, true)
  b[12] = 2
  for (const [offset, n] of [
    [68, 240],
    [72, 310],
    [80, 152],
    [84, 95],
  ])
    v.setUint32(offset, n, true)
  const gps = new Uint8Array(60),
    g = new DataView(gps.buffer)
  for (const [i, t] of [1, 2, 2, 120, 301].entries()) {
    g.setUint32(i * 12, midnight + t, true)
    g.setInt32(i * 12 + 4, -23456789, true)
    g.setInt32(i * 12 + 8, 488640000, true)
  }
  for (const enabled of [false, true]) {
    const h = new History(enabled)
    h.add({ family: 0xffff, command: 0xa05a, body: gps }, "D399")
    h.add({ family: 0x160, command: 1, body: b }, "D399")
    const [session] = h.workouts
    assert.equal(session.running?.stride, 95)
    assert.equal(session.points.length, enabled ? 3 : 0)
    if (enabled) {
      assert.match(gpx(session.points), /lon="-2.3456789"/)
      assert.match(gpx(session.points), /<\/trkseg><trkseg>/)
    }
  }
})
test("Essential messages are scoped hints only", () => {
  for (const id of ["B190", "B173", "B155"] as const) {
    const event = (...d: number[]) => decode({ command: 0xe018, id: 1, data: of(...d) }, {}, id)
    assert.equal(event(0, 1).memoRequest?.kind, id === "B155" ? undefined : "start")
    assert.equal(event(1, 2).memoRequest?.kind, id === "B155" ? undefined : "stop")
    assert.deepEqual(event(0, 3), {})
    assert.deepEqual(event(0), {})
  }
})
