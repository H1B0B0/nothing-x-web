import { test, type TestContext } from "node:test"
import assert from "node:assert/strict"
import { Session } from "../src/device/cmf/session.ts"
import { Channel } from "../src/device/cmf/channel.ts"
import { pulseUpdate } from "../src/device/cmf/measurements.ts"

const pulse5 = [1, 1, 44, 1, 0, 0, 0, 0, 0, 0]
const pulse10 = [1, 1, 88, 2, 0, 0, 0, 0, 0, 0]
function watch(t: TestContext, id: "D395" | "D398" | "D399" = "D399") {
  const replies: (number[] | undefined)[] = []
  const query = t.mock.method(Channel.prototype, "request", async (family: number) => {
    if (family === 0x5c) return Uint8Array.of(66, 0)
    const b = replies.shift()
    return b ? Uint8Array.from(b) : undefined
  })
  const s = new Session({} as BluetoothRemoteGATTServer, id, () => {})
  const calls = () => query.mock.calls.map((c) => c.arguments).filter((args) => args[0] !== 0x5c)
  return { s, replies, calls }
}
for (const id of ["D395", "D398", "D399"] as const) {
  test(id + " finder is a session-scoped listener with no outbound commands", async (t) => {
    const { s, calls } = watch(t, id)
    const subscribe = () => s.listenFinder(() => {})
    assert.throws(subscribe)
    await s.battery()
    const release = subscribe()
    assert.throws(subscribe)
    release()
    const releaseNext = subscribe()
    release()
    assert.throws(subscribe)
    releaseNext()
    s.close()
    assert.throws(subscribe)
    assert.equal(calls().length, 0)
  })
}
test("D399 screen query requires the complete six-word resolution reply", async (t) => {
  const { s, replies, calls } = watch(t)
  await assert.rejects(s.screenResolution())
  await s.battery()
  assert.deepEqual(calls(), [])
  const layout = [210, 1, 210, 1, 210, 1, 210, 1, 104, 1, 104, 1]
  replies.push(layout)
  assert.deepEqual(await s.screenResolution(), { width: 466, height: 466 })
  const invalid = [
    undefined,
    [],
    layout.slice(0, -1),
    [...layout, 0],
    ...layout.map((_, i) => layout.with(i, 0)),
  ]
  for (const data of invalid) {
    replies.push(data)
    await assert.rejects(s.screenResolution())
  }
  s.close()
  await assert.rejects(s.screenResolution())
  assert.equal(calls().length, invalid.length + 1)
  for (const args of calls()) assert.deepEqual(args, [0xffff, 0x907f, 0xa07f, Uint8Array.of(0), "read"])
})
for (const id of ["D395", "D398"] as const) {
  test(id + " never requests the D399 screen resolution", async (t) => {
    const { s, calls } = watch(t, id)
    await s.battery()
    await assert.rejects(s.screenResolution())
    assert.deepEqual(calls(), [])
  })
}
test("a D398 linked workout pulse is a single explicit snapshot, never a workout control", async (t) => {
  const { s, replies, calls } = watch(t, "D398")
  await assert.rejects(s.workoutSnapshot())
  await s.battery()
  assert.deepEqual(calls(), [])
  const rest = Array(18).fill(0)
  replies.push([134, ...rest], [0, ...rest])
  assert.equal((await s.workoutSnapshot()).bpm, 134)
  assert.equal((await s.workoutSnapshot()).bpm, undefined)
  for (const data of [undefined, [], [80], [80, ...rest, 0], [29, ...rest], [231, ...rest]]) {
    replies.push(data)
    await assert.rejects(s.workoutSnapshot())
  }
  s.close()
  await assert.rejects(s.workoutSnapshot())
  assert.equal(calls().length, 8)
  for (const call of calls()) assert.deepEqual(call, [0xffff, 0x9078, 0xa078, Uint8Array.of(0), "read"])
})
for (const id of ["D395", "D399"] as const)
  test(id + " never requests the D398 linked workout pulse", async (t) => {
    const { s, calls } = watch(t, id)
    await s.battery()
    await assert.rejects(s.workoutSnapshot())
    assert.deepEqual(calls(), [])
  })
test("D399 pulse choices match the four official options and always reserve the last four bytes", () => {
  for (const n of [1, 3, 5, 10])
    assert.deepEqual(
      [...pulseUpdate(n)],
      [1, 1, (n * 60) % 256, Math.floor((n * 60) / 256), 0, 0, 0, 0, 0, 0],
    )
  for (const n of [0, 2, 4, 5.1, 15, NaN, Infinity, -1]) assert.throws(() => pulseUpdate(n))
})
test("pulse interval uses a fresh snapshot, one update and an independent readback", async (t) => {
  const { s, replies, calls } = watch(t)
  await s.battery()
  replies.push(pulse5, pulse10, pulse10)
  assert.deepEqual(await s.updateHeartInterval(5, 10), { minutes: 10, editable: true })
  const get = [0xffff, 0x908c, 0xa08c, Uint8Array.of(0, 1), "read"]
  assert.deepEqual(calls(), [get, [0xffff, 0x908c, 0xa08c, Uint8Array.from(pulse10)], get])
})
test("blank, stale and short pulse reports cannot trigger a write", async (t) => {
  const { s, replies, calls } = watch(t)
  await s.battery()
  for (const before of [pulse10, pulse5.slice(0, 6), [...pulse5.slice(0, -1), 1], [], undefined]) {
    replies.push(before)
    await assert.rejects(s.updateHeartInterval(5, 10))
  }
  await assert.rejects(s.updateHeartInterval(5, 5))
  await assert.rejects(s.updateHeartInterval(5, 7))
  assert.equal(calls().length, 5)
  for (const row of calls()) assert.deepEqual(row, [0xffff, 0x908c, 0xa08c, Uint8Array.of(0, 1), "read"])
})
test("D399 sleep switch sends a boolean only after checking the original state", async (t) => {
  const { s, replies, calls } = watch(t)
  await s.battery()
  replies.push([1, 1], [1, 0], [1, 0])
  assert.equal(await s.updateAdvancedSleep(true, false), false)
  const get = [0xffff, 0x9096, 0xa096, Uint8Array.of(0), "read"]
  assert.deepEqual(calls(), [get, [0xffff, 0x9096, 0xa096, Uint8Array.of(1, 0)], get])
  replies.push([1, 0])
  await assert.rejects(s.updateAdvancedSleep(true, false))
  assert.equal(calls().length, 4)
  assert.deepEqual(calls()[3], get)
})
test("both health controls reject divergent readbacks or unknown acknowledgements without retrying", async (t) => {
  const { s, replies, calls } = watch(t)
  await s.battery()
  for (const ack of [[0], [1, 4], undefined]) {
    replies.push([1, 0], ack)
    await assert.rejects(s.updateAdvancedSleep(false, true))
    replies.push(pulse5, ack)
    await assert.rejects(s.updateHeartInterval(5, 10))
  }
  replies.push([1, 0], [1], [1, 0], pulse5, [1], pulse5)
  await assert.rejects(s.updateAdvancedSleep(false, true))
  await assert.rejects(s.updateHeartInterval(5, 10))
  assert.equal(calls().length, 18)
  assert.equal(replies.length, 0)
})
for (const id of ["D395", "D398", "D399"] as const)
  test(id + " blocks advanced health changes without a ready D399", async (t) => {
    const { s, calls } = watch(t, id)
    if (id !== "D399") await s.battery()
    await assert.rejects(s.updateAdvancedSleep(false, true))
    await assert.rejects(s.updateHeartInterval(5, 10))
    assert.equal(calls().length, 0)
  })
test("D399 rejects a custom message until the user confirms a new visible test", async (t) => {
  const { s, replies, calls } = watch(t)
  await s.battery()
  const send = () => s.sendMessage("Titre", "Bonjour")
  assert.equal(s.confirmMessageTest(true), "idle")
  replies.push([0], [0], [0])
  await s.notify()
  assert.throws(send, /Testez/)
  assert.equal(s.confirmMessageTest(false), "idle")
  assert.equal(s.confirmMessageTest(true), "idle")
  assert.throws(send, /Testez/)
  await s.notify()
  assert.equal(s.confirmMessageTest(true), "visible")
  await send()
  assert.equal(calls().length, 3)
  await assert.rejects(s.notify())
  assert.throws(send, /Testez/)
})

for (const model of ["D395", "D398", "D399"] as const) {
  test(
    model + " refuses stale monitoring flags and requires verification after the change",
    async (t) => {
      const { s, replies, calls } = watch(t, model)
      await assert.rejects(s.changeMonitoring("pulse", true, false))
      await s.battery()
      replies.push([1, 0])
      await assert.rejects(s.changeMonitoring("pulse", true, false))
      assert.equal(calls().length, 1)
      replies.push([1, 1], [], [1, 1])
      await assert.rejects(s.changeMonitoring("pulse", true, false))
      replies.push([1, 1], [0], [1, 0])
      await s.changeMonitoring("pulse", true, false)
      assert.deepEqual(calls().slice(-3), [
        [0x9b, 2, 1, Uint8Array.of(1), "read"],
        [0x9b, 1, 3, Uint8Array.of(1, 0)],
        [0x9b, 2, 1, Uint8Array.of(1), "read"],
      ])
    },
  )
}
