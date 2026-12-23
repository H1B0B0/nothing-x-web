import assert from "node:assert/strict"
import test from "node:test"
import { localRecords } from "../src/device/cmf/localActivity.ts"
import type { WatchModel } from "../src/device/watchModels.ts"

const start = new Date(2025, 0, 15, 12).getTime() / 1000
function snapshots(...samples: [number, number, number, number][]) {
  const data = new DataView(new ArrayBuffer(samples.length * 32 + 3), 3)
  samples.forEach((values, i) => {
    values.forEach((value, j) => data.setUint32(i * 32 + 4 * j, value, true))
  })
  return data
}
function read(model: WatchModel["id"], data: DataView) {
  const result = localRecords(model, "activity", data)
  assert.equal(result.kind, "activity")
  return result.days
}

for (const model of ["D395", "D398", "D399"] as const) {
  test(model + " local counters use the latest sample per local day even after a reset", () => {
    const data = snapshots(
      [start, 880, 715, 26],
      [start + 86400, 217, 153, 14],
      [start, 880, 715, 26],
      [start - 60, 1050, 932, 41],
    )
    assert.deepEqual(
      read(model, data).map((d) => d.steps),
      [217, 880],
    )
  })
}

test("local reports hide unknown units and keep Watch 3 Pro energy fields separate", () => {
  const data = snapshots([start, 785, 803, 36700])
  const [first] = read("D395", data)
  assert.equal(first.metres, undefined)
  assert.equal(first.kcal, undefined)
  assert.equal(read("D398", data)[0].kcal, 36.7)
  data.setUint32(12, 31, true)
  assert.equal(read("D398", data)[0].kcal, undefined)
  data.setUint16(14, 510, true)
  data.setUint8(16, 2)
  data.setUint16(17, 600, true)
  const [third] = read("D399", data)
  assert.equal(third.kcal, 31)
  assert.equal(third.total, 600)
  assert.equal(third.standing, 2)
  assert.equal(third.metres, 803)
  assert.throws(() => read("D398", data))
})

test("decoded files reject unknown activity fields, bad sizes and untyped wide resting pulse", () => {
  const data = snapshots([start, 80, 68, 4100])
  data.setUint8(30, 1)
  for (const id of ["D395", "D398", "D399"] as const) {
    for (const size of [0, 31, 512032])
      assert.throws(() => read(id, new DataView(new ArrayBuffer(size))))
    assert.throws(() => read(id, data))
    const pulse = new DataView(data.buffer, 3, 8)
    assert.throws(() => localRecords(id, "rest", pulse))
    assert.equal(localRecords(id, "hr", pulse).kind, "hr")
    assert.equal(localRecords(id, "rest", new DataView(data.buffer, 3, 5)).kind, "rest")
  }
})
