import { test } from "node:test"
import assert from "node:assert/strict"
import {
  changed,
  clocks,
  cycle,
  localTime,
  sleepTarget,
  tasks,
  type Task,
} from "../src/device/cmf/planner.ts"
import { cities } from "../src/device/cmf/cities.ts"
import { installed } from "../src/device/cmf/records.ts"
import { editReply, kilograms, widgets } from "../src/device/cmf/personal.ts"

const of = Uint8Array.of.bind(Uint8Array)
test("world clocks preserve the observed byte order and reject ambiguity", () => {
  assert.equal(Object.keys(cities).length, 125)
  for (const time of Object.keys(cities)) assert.match(localTime(+time, new Date(0)), /^\d\d:\d\d$/)
  assert.equal(localTime(14, new Date("2026-07-14T12:00Z")), "14:00")
  for (const little of [true, false]) {
    const first = of(1, 1, ...(little ? [1, 0] : [0, 1]))
    const next = changed(first, { kind: "clocks", add: 125 })
    assert.deepEqual(clocks(next), { ids: [1, 125], little })
    assert.deepEqual(changed(next, { kind: "clocks", remove: 125 }), first)
    assert.throws(() => changed(next, { kind: "clocks", add: 1 }))
    assert.throws(() => changed(first, { kind: "clocks", remove: 1 }))
  }
  for (const b of [of(1, 0), of(1, 2, 1, 0, 0, 2), of(1, 1, 0, 126), of(1, 2, 0, 1)])
    assert.throws(() => changed(b, { kind: "clocks", add: 7 }))
})
const task: Task = {
  id: 0,
  at: 1900000000,
  enabled: true,
  done: false,
  repeat: 5,
  days: 65,
  title: "École",
}
test("task lists preserve existing entries and allocate only unused identifiers", () => {
  const first = changed(of(1, 0), { kind: "tasks", task })
  assert.deepEqual([...first.slice(0, 12)], [1, 1, 1, 1, 113, 63, 179, 0, 0, 65, 5, 6])
  const second = changed(first, { kind: "tasks", task: { ...task, title: "B" } })
  const done = changed(second, { kind: "tasks", task: { ...task, id: 1, done: true } })
  assert.deepEqual(tasks(done)[0], { ...task, id: 1, done: true })
  const b = changed(done, { kind: "tasks", remove: 1 })
  assert.equal(tasks(b)[0].title, "B")
  assert.deepEqual(
    tasks(changed(b, { kind: "tasks", task })).map((t) => t.id),
    [2, 1],
  )
  assert.deepEqual(changed(first, { kind: "tasks", remove: 1 }), of(1, 0))
  assert.throws(() => changed(b, { kind: "tasks", remove: 99 }))
  assert.throws(() => tasks(second.slice(0, -1)))
  assert.throws(() => tasks(of(...first, 0)))
  assert.throws(() => tasks(of(1, 2, ...first.slice(2), ...first.slice(2))))
  for (const bad of [
    { days: 0 },
    { repeat: 6 },
    { repeat: 4 },
    { title: "💡".repeat(38) },
    { title: "\u0000" },
    { at: 1 },
    { id: 4 },
  ])
    assert.throws(() => changed(first, { kind: "tasks", task: { ...task, ...bad } }))
  let full = of(1, 0)
  for (let i = 0; i < 40; i++) full = changed(full, { kind: "tasks", task })
  assert.throws(() => changed(full, { kind: "tasks", task }))
})
test("cycle settings retain the existing timestamps and all three alerts", () => {
  const raw = of(1, 0, 0, 1, 3, 1, 2, 0, 1, 5, 28, 103, 10, 0, 0, 103, 10, 0, 0, 103, 11, 0, 0)
  const edit = { kind: "cycle", enabled: true, notify: true, length: 34, period: 6 } as const
  const next = changed(raw, edit)
  assert.deepEqual([...next], [1, 1, 1, 1, 3, 1, 2, 0, 1, 6, 34, ...raw.slice(11)])
  assert.equal(cycle(raw).enabled, false)
  assert.throws(() => cycle(raw.slice(0, -1)))
  assert.throws(() => cycle(of(...raw.slice(0, 19), 103, 9, 0, 0)))
  assert.throws(() => changed(raw, { ...edit, length: 91 }))
  assert.throws(() => changed(raw, { ...edit, period: 1 }))
})
test("sleep targets enforce the watch limits in minutes", () => {
  const raw = of(1, 224, 1)
  assert.equal(sleepTarget(raw), 480)
  assert.deepEqual(changed(raw, { kind: "sleep", minutes: 1440 }), of(1, 160, 5))
  for (const minutes of [0, 239, 1441, 340.5])
    assert.throws(() => changed(raw, { kind: "sleep", minutes }))
})
test("full pages and sport parameters remain intact during home screen edits", () => {
  const raw = of(1, 0, 2, 1, 2, 95, 0, 90, 8, 2, 17, 1)
  const next = changed(raw, { kind: "screens", first: 1 })
  assert.deepEqual(next, of(1, 0, 2, 2, 17, 1, 1, 2, 95, 0, 90, 8))
  assert.equal(widgets(next)[0][0].id, 273)
  const loop = changed(next, { kind: "screens", loop: true })
  assert.equal(loop[1], 1)
  assert.deepEqual(
    changed(loop, { kind: "screens", row: 1, tile: 0, replace: 1 }),
    of(1, 1, 2, 2, 17, 1, 1, 2, 1, 0, 90, 8),
  )
  for (const [row, tile, replace] of [
    [0, 0, 1],
    [1, 0, 65],
    [1, 1, 90],
    [1, 2, 1],
    [1, 0, 64],
  ])
    assert.throws(() => changed(loop, { kind: "screens", row, tile, replace }))
  assert.throws(() => widgets(of(1, 0, 1, 1, 3, 1, 0, 7, 0, 13, 0)))
  assert.throws(() => widgets(of(1, 0, 1, 2, 17)))
})
test("photo list accepts the two reported envelopes, never duplicates or partial IDs", () => {
  const sample = of(1, 2, 3, 7, 69, 1, 0, 0, 208, 63, 81, 113, 220, 156, 77, 58)
  assert.deepEqual(installed(sample), { index: 2, capacity: 7, ids: [325, 1901150160, 978164956] })
  assert.deepEqual(installed(of(...sample, 255, 255, 255, 255)), installed(sample))
  assert.throws(() => installed(sample.slice(0, -1)))
  assert.throws(() => installed(of(1, 0, 2, 3, 1, 0, 0, 0, 1, 0, 0, 0)))
})
test("profile input converts pounds once and reply limits include UTF-8 bytes", () => {
  assert.equal(kilograms(159, "lb"), 72)
  assert.equal(kilograms(72, "kg"), 72)
  assert.throws(() => kilograms(65, "lb"))
  assert.throws(() => kilograms(120.2, "kg"))
  assert.throws(() => editReply(of(1, 1, 3, 1, 0, 65), 0, "à".repeat(61)))
})
test("D399 preserves quiet hours on disable and validates the whole schedule", () => {
  const b = of(1, 0, 1, 23, 0, 0, 0, 0, 0, 0, 0, 7, 0, 0, 0, 30, 0, 0, 0)
  const edit = { kind: "quiet", mode: "scheduled", start: "22:15", end: "06:45" } as const
  assert.deepEqual(changed(b, edit), of(1, 0, 1, 22, 0, 0, 0, 15, 0, 0, 0, 6, 0, 0, 0, 45, 0, 0, 0))
  assert.deepEqual(changed(b, { ...edit, mode: "off" }), of(1, 0, 0, ...b.slice(3)))
  assert.throws(() => changed(b, { ...edit, start: edit.end }))
  assert.throws(() => changed(b, { ...edit, start: "24:00" }))
  assert.throws(() => changed(b.slice(0, 5), edit))
  assert.throws(() => changed(of(1, 1, 1, ...b.slice(3)), edit))
  assert.throws(() => changed(of(1, 0, 1, 23, 1, ...b.slice(5)), edit))
  const enable = { kind: "quick", enabled: true } as const
  assert.deepEqual(changed(of(1, 0), enable), of(1, 1))
  assert.throws(() => changed(of(1, 0, 0), enable))
})
