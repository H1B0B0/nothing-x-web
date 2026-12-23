import test from "node:test"
import assert from "node:assert/strict"
import { alarmOptions, alarms, changeAlarm } from "../src/device/cmf/records.ts"
import { Channel } from "../src/device/cmf/channel.ts"
import { Session } from "../src/device/cmf/session.ts"
import type { Bytes } from "../src/device/cmf/frames.ts"

function fixture(n = 2) {
  const b = new Uint8Array(4 + 40 * n).subarray(4)
  for (let i = 0; i < n; i++) {
    new DataView(b.buffer, b.byteOffset).setUint32(i * 40, 48600 + 3600 * i)
    b.set([i, 1, 0x15, i === 1 ? 0xff : 0], i * 40 + 4)
    b.set(new TextEncoder().encode("Réveil " + i), i * 40 + 8)
  }
  return b
}
const duplicate = { model: "D398", operation: "duplicate" } as const
const remove = { model: "D395", operation: "remove" } as const

test("CMF weekday selection, including once and every day, edits byte 6 only", () => {
  const b = fixture()
  b[47] = 0xab
  b[79] = 17
  for (const model of ["D395", "D398"] as const) {
    for (let mask = 0; mask <= 127; mask++) {
      const expected = b.slice()
      expected[46] = mask
      const actual = changeAlarm(b, 1, "14:30", true, undefined, { model, repeat: String(mask) })
      assert.deepEqual(actual, expected)
      assert.equal(b[46], 0x15)
    }
  }
})

test("unknown repeat encodings and unsupported models cannot be edited or resized", () => {
  const b = fixture()
  const set = (repeat: string, model: "D398" | "D399" = "D398") =>
    changeAlarm(b, 0, "13:30", true, undefined, { model, repeat })
  for (const value of ["", "  ", "-1", "1.5", "1e2", "020", "128", "255"])
    assert.throws(() => set(value))
  assert.throws(() => set("7", "D399"))
  assert.throws(() => changeAlarm(b, 0, "13:30", true, undefined, { ...remove, model: "D399" }))
  assert.throws(() => changeAlarm(b, 0, "13:30", true, undefined, { ...remove, operation: "foo" }))
  b[6] = 0x81
  assert.equal(alarmOptions(b, "D398").rows[0].canRepeat, false)
  assert.throws(() => set("7"))
  assert.equal(changeAlarm(b, 0, "07:30", false)[6], 0x81)
  assert.throws(() => alarms(new Uint8Array(41)))
})

test("adding a copy preserves all original rows, carries the flag and enforces slot capacity", () => {
  const source = fixture(4)
  const next = changeAlarm(source, 1, "21:09", false, "Soir", { ...duplicate, repeat: "96" })
  assert.deepEqual(next.slice(0, source.length), fixture(4))
  assert.deepEqual(alarms(next)[4], {
    index: 4,
    name: "Soir",
    seconds: 76140,
    flags: 0xff,
    enabled: false,
    repeat: 96,
  })
  assert.equal(alarmOptions(next, "D398").canDuplicate, false)
  assert.throws(() => changeAlarm(next, 0, "22:01", true, undefined, duplicate))
  assert.throws(() => changeAlarm(source, 0, "14:30", true, undefined, duplicate))
  assert.throws(() => changeAlarm(source, 2, "22:01", true, "é".repeat(17), duplicate))
  assert.deepEqual(source, fixture(4))
})

test("removal compacts only trailing indexes and never clears the last alarm", () => {
  const b = fixture(4)
  for (const index of [0, 1, 2, 3]) {
    const next = changeAlarm(b, index, "", false, undefined, remove)
    const rows = alarms(b).filter((a) => a.index !== index)
    assert.deepEqual(
      alarms(next),
      rows.map((row, i) => ({ ...row, index: i })),
    )
  }
  assert.deepEqual(b, fixture(4))
  assert.throws(() => changeAlarm(fixture(1), 0, "", false, undefined, remove))
  assert.throws(() => changeAlarm(fixture(0), 0, "21:30", true, undefined, duplicate))
})

test("non-compact, unfamiliar and legacy padded layouts never get moved or cloned", () => {
  for (const [offset, value] of [
    [4, 2],
    [6, 0x80],
    [7, 42],
    [39, 65],
  ]) {
    const b = fixture()
    b[offset] = value
    const options = alarmOptions(b, "D395")
    assert.equal(options.canRemove, false)
    assert.equal(options.canDuplicate, false)
    assert.throws(() => changeAlarm(b, 1, "", false, undefined, remove))
    assert.throws(() => changeAlarm(b, 1, "17:00", false, undefined, duplicate))
    if (offset === 39) assert.equal(options.rows[0].canRename, false)
  }
})

test("CMF alarm operations require a fresh list, acknowledged write and exact readback", async (t) => {
  let state = fixture()
  let writes = 0
  let mode = "normal"
  t.mock.method(
    Channel.prototype,
    "request",
    async (family: number, cmd: number, reply: number, body?: Bytes) => {
      if (family === 0x5c) return Uint8Array.of(71, 0)
      assert.equal(family, 0x63)
      if (cmd === 2) {
        assert.equal(reply, 1)
        return state.slice()
      }
      assert.equal(cmd, 1)
      assert.equal(reply, 3)
      assert.ok(body)
      writes++
      if (mode === "no ack") return
      if (mode === "normal") state = body.slice()
      return new Uint8Array()
    },
  )
  const s = new Session({ connected: true } as BluetoothRemoteGATTServer, "D398", () => assert.fail())
  await s.battery()
  const previous = await s.read("alarm")
  const fields = new FormData()
  fields.set("repeat", "0")
  fields.set("operation", "duplicate")
  const after = await s.change("alarm", previous, true, "07:30", 0, fields)
  assert.equal(alarms(after)[2].repeat, 0)
  assert.equal(writes, 1)
  fields.set("operation", "remove")
  await assert.rejects(s.change("alarm", previous, true, "", 1, fields), /a changé/)
  assert.equal(writes, 1)
  mode = "no ack"
  await assert.rejects(s.change("alarm", after, true, "", 1, fields), /Aucune confirmation/)
  mode = "unchanged"
  await assert.rejects(s.change("alarm", after, true, "", 1, fields), /relue différente/)
  assert.equal(writes, 3)
})
