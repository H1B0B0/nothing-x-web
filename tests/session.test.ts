import { test, type TestContext } from "node:test"
import assert from "node:assert/strict"
import { setImmediate, setTimeout } from "node:timers/promises"
import { Session } from "../src/device/session.ts"
import type { Model } from "../src/device/models.ts"
import { Decoder, encode, type Frame } from "../src/device/protocol.ts"
import { queries, type State } from "../src/device/settings.ts"

Object.defineProperty(globalThis, "window", { value: globalThis })

async function fixture(t: TestContext, pauseAt?: number, model: Model = "B173") {
  let input!: ReadableStreamDefaultController<Uint8Array>
  const device = {
    requests: [] as Frame[],
    warnings: [] as string[],
    async waitForWarning() {
      const deadline = performance.now() + 2500
      while (!this.warnings.length && performance.now() < deadline) await setTimeout(10)
      assert.ok(this.warnings.length, "Timed out waiting for the session warning")
    },
    state: {} as State,
    pending: {} as State,
    pauseAt,
    anc: 1,
    bass: [0, 0],
    reply({ id, command }: Frame, data: number[] = [0]) {
      input.enqueue(encode(id, [command & 0x7fff, data]))
    },
  }
  const decoder = new Decoder()
  const port = Object.assign(new EventTarget(), {
    open: async () => {},
    close: async () => {},
    readable: new ReadableStream<Uint8Array>({
      start(controller) {
        input = controller
      },
    }),
    writable: new WritableStream<Uint8Array>({
      write(bytes) {
        const [request] = decoder.push(bytes)
        device.requests.push(request)
        if (request.command === device.pauseAt) return
        const data: Record<number, number[]> = {
          0xc007: [1, 2, 68],
          0xc04e: device.bass,
          0xc042: [49],
          0xc01e: [1, device.anc, 0],
        }
        device.reply(request, data[request.command])
      },
    }),
  }) as unknown as SerialPort
  const session = new Session(port, model)
  t.after(() => session.close())
  session.onData = (state, pending) => Object.assign(device, { state, pending })
  session.onWarning = (s) => device.warnings.push(s)
  await session.start()
  await setImmediate()
  return { device, session }
}

test("replies advance setup immediately, a user action gets the next slot", async (t) => {
  const commands = queries("B173")
  const { device, session } = await fixture(t, commands[3])
  assert.deepEqual(
    device.requests.map((r) => r.command),
    commands.slice(0, 4),
  )
  session.change({ anc: 7 })
  assert.equal(device.state.anc, 7)
  assert.equal(device.pending.anc, 7)
  const held = device.requests[3]
  device.reply({ ...held, id: 0 })
  await setImmediate()
  assert.equal(device.requests.length, 4)
  device.anc = 7
  device.reply(held)
  await setImmediate()
  assert.deepEqual(
    device.requests.slice(4).map((r) => r.command),
    [0xf00f, 0xc01e, ...commands.slice(4)],
  )
  assert.equal(device.pending.anc, undefined)
  // Late reply from the first noise mode read must not undo the change.
  device.reply(device.requests[2], [1, 1, 0])
  await setImmediate()
  assert.equal(device.state.anc, 7)
  assert.deepEqual(device.warnings, [])
})

test("rapid noise changes only send the latest queued mode and verify it once", async (t) => {
  const { device, session } = await fixture(t, 0xf00f)
  session.change({ anc: 5 })
  await setImmediate()
  const first = device.requests.at(-1)!
  session.change({ anc: 1 })
  session.change({ anc: 7 })
  device.pauseAt = undefined
  device.anc = 7
  device.reply(first)
  await setImmediate()
  assert.deepEqual(
    device.requests.filter((r) => r.command === 0xf00f).map((r) => r.data[1]),
    [5, 7],
  )
  assert.equal(device.requests.filter((r) => r.command === 0xc01e).length, 2)
  assert.equal(device.state.anc, 7)
  assert.equal(device.pending.anc, undefined)
  assert.deepEqual(device.warnings, [])
})

test("a write acknowledgement alone never confirms the preview", async (t) => {
  const { device, session } = await fixture(t)
  session.change({ anc: 7 })
  await setImmediate()
  assert.equal(device.pending.anc, 7)
  await device.waitForWarning()
  assert.equal(device.pending.anc, undefined)
  assert.equal(device.state.anc, 1)
  assert.equal(device.warnings.length, 1)
})

test("unanswered reads expire and restore the last device state", async (t) => {
  const { device, session } = await fixture(t)
  device.pauseAt = 0xc01e
  session.change({ anc: 7 })
  await device.waitForWarning()
  assert.equal(device.state.anc, 1)
  assert.equal(device.pending.anc, undefined)
  assert.equal(device.warnings.length, 1)
})

test("rapid Bass Boost changes skip queued levels and a refused change restores the confirmed level", async (t) => {
  const { device, session } = await fixture(t, 0xf051)
  const select = (level: number) => session.change({ bass: { enabled: true, level } })
  select(2)
  await setImmediate()
  const first = device.requests.at(-1)!
  select(4)
  select(5)
  assert.equal(device.pending.bass?.level, 5)
  device.bass = [1, 10]
  device.pauseAt = undefined
  device.reply(first)
  await setImmediate()
  assert.deepEqual(
    device.requests.filter((r) => r.command === 0xf051).map((r) => [...r.data]),
    [
      [1, 4],
      [1, 10],
    ],
  )
  assert.deepEqual(device.state.bass, { enabled: true, level: 5 })
  assert.equal(device.pending.bass, undefined)
  assert.deepEqual(device.warnings, [])

  select(1)
  assert.equal(device.state.bass?.level, 1)
  await device.waitForWarning()
  assert.deepEqual(device.state.bass, { enabled: true, level: 5 })
  assert.equal(device.pending.bass, undefined)
  assert.equal(device.warnings.length, 1)
})

test("repeat taps queue one fit test and only a fit notification ends it", async (t) => {
  const { device, session } = await fixture(t, 0xf014)
  session.testFit()
  session.testFit()
  await setImmediate()
  const reports = device.requests.filter((r) => r.command === 0xf014)
  assert.equal(reports.length, 1)
  device.reply(reports[0])
  await setImmediate()
  assert.equal(device.state.fit, "running")
  device.reply({ id: 0, command: 0xe00d, data: new Uint8Array() }, [0, 1])
  await setImmediate()
  assert.deepEqual(device.state.fit, [0, 1])
})

test("a late Ear (stick) version response starts a gated mode read even when the queue is empty", async (t) => {
  const { device } = await fixture(t, 0xc042, "B157")
  const version = device.requests.find((r) => r.command === 0xc042)!
  await setTimeout(165)
  assert.equal(
    device.requests.some((r) => r.command === 0xc01e),
    false,
  )
  device.reply(version, [...new TextEncoder().encode("1.0.2.20")])
  await setImmediate()
  assert.deepEqual([...device.requests.find((r) => r.command === 0xc01e)!.data], [3])
  assert.equal(device.state.anc, 1)
})

test("do not replay a queued or duplicate ring, always stop on session close", async (t) => {
  const { session, device } = await fixture(t, 0xc042)
  session.find(2)
  session.stopFinding()
  device.reply(device.requests.at(-1)!, [49])
  await setImmediate()
  const writes = () => device.requests.filter((r) => r.command === 0xf002).map((r) => [...r.data])
  assert.deepEqual(writes(), [])
  session.find(3)
  assert.deepEqual(writes(), [])
  session.find(2)
  session.find(2)
  await setImmediate()
  assert.deepEqual(writes(), [[2, 1]])
  assert.equal(device.state.finder?.message, "Sonnerie non confirmée")
  await session.close()
  assert.deepEqual(writes(), [
    [2, 1],
    [2, 0],
  ])
})

test("Audiodo and game mode bursts trigger a single read each, never a write", async (t) => {
  const { device } = await fixture(t)
  const start = device.requests.length
  for (let i = 0; i < 10; i++) {
    device.reply({ id: 0, command: 0xe019, data: new Uint8Array() }, [1])
    device.reply({ id: 0, command: 0xe005, data: new Uint8Array() }, [])
  }
  await setImmediate()
  await setTimeout(110)
  const reads = device.requests.slice(start)
  assert.deepEqual(
    reads.map((frame) => frame.command),
    [0xc05a, 0xc041],
  )
  assert.equal(device.state.soundProfile, 0)
  assert.equal(device.state.latency, undefined)
  device.reply(reads[0], [1])
  device.reply(reads[1], [1])
  await setImmediate()
  assert.equal(device.state.soundProfile, 1)
  assert.equal(device.state.latency, true)
})

test("profile events respect the backend, revision and packet shape", async (t) => {
  const push = { id: 0, command: 0xe019, data: new Uint8Array() }
  const models = ["B170", "B175", "B184", "B192", "B171", "B191", "B173"] as const
  const sessions = await Promise.all(models.map((id) => fixture(t, undefined, id)))
  const offsets = sessions.map(({ device }) => device.requests.length)
  for (const [i, { device }] of sessions.entries()) {
    if (models[i] === "B170")
      device.reply(
        device.requests.find((r) => r.command === 0xc042)!,
        [...new TextEncoder().encode("1.0.1.74")],
      )
    if (models[i] === "B191") device.reply({ ...push, command: 0xe005 })
    if (models[i] === "B173") {
      for (const payload of [[], [2], [1, 0]]) device.reply(push, payload)
    } else device.reply(push, [1])
  }
  await setImmediate()
  await setTimeout(110)
  for (const [i, { device }] of sessions.entries()) {
    const expected = ["B175", "B184", "B192"].includes(models[i]) ? [0xc05a] : []
    assert.deepEqual(
      device.requests.slice(offsets[i]).map((frame) => frame.command),
      expected,
    )
  }
})

test("an Auracast event triggers a fresh source check without probing unrelated settings", async (t) => {
  const { device, session } = await fixture(t, undefined, "B192")
  assert.equal(device.state.auracast, false)
  const start = device.requests.length
  device.pauseAt = 0xc06b
  device.reply({ id: 0, command: 0xe025, data: new Uint8Array() }, [1])
  await setImmediate()
  assert.deepEqual(
    device.requests.slice(start).map((frame) => frame.command),
    [0xc06b],
  )
  device.reply(device.requests.at(-1)!, [1, 1, 2, 3, 4, 5, 6, 0])
  await setImmediate()
  assert.equal(device.state.auracast, true)
  assert.throws(() => session.change({ dual: true }), /Double connexion/)
})

test("leaving stereo drops peer details and prevents incompatible changes in party mode", async (t) => {
  const { device, session } = await fixture(t, undefined, "E494")
  const event = { id: 0, command: 0xe026, data: new Uint8Array() }
  device.reply(event, [1, 0, 85, 1, 2, 3, 4, 5, 6])
  await setImmediate()
  assert.deepEqual(device.state.speakerGroup, { mode: "stereo", channel: "left", peerBattery: 85 })
  device.reply(event, [2])
  await setImmediate()
  assert.deepEqual(device.state.speakerGroup, { mode: "party" })
  assert.throws(() => session.change({ eq: 1 }), /mode fête/)
})

test("Ear (open) only asks about adaptive volume after a compatible firmware reply", async (t) => {
  const { device } = await fixture(t, undefined, "B174")
  const version = device.requests.find((r) => r.command === 0xc042)!
  assert.equal(
    device.requests.some((r) => r.command === 0xc061),
    false,
  )
  device.reply(version, [...new TextEncoder().encode("1.0.1.27")])
  await setImmediate()
  assert.equal(device.requests.at(-1)?.command, 0xc061)
  assert.equal(device.state.adapterVolume, 0)
  device.reply(version, [...new TextEncoder().encode("1.0.1.28")])
  await setImmediate()
  assert.equal(device.state.adapterVolume, undefined)
})

test("a stale timer cannot confirm a night timer change even if the night flag matches", async (t) => {
  const { device, session } = await fixture(t, undefined, "E494")
  const reply = (command: number, data: number[]) =>
    device.reply(
      device.requests.find((r) => r.command === command)!,
      data,
    )
  reply(0xc072, [1, 30, 0])
  reply(0xc04e, [0, 6])
  await setImmediate()
  device.pauseAt = 0xc072
  session.change({ nightDelay: 720 })
  await setImmediate()
  assert.deepEqual([...device.requests.at(-2)!.data], [1, 208, 2])
  device.reply(device.requests.at(-1)!, [1, 30, 0])
  await device.waitForWarning()
  assert.equal(device.state.nightMinutes, 30)
})

test("the physical Flat EQ event refreshes affected controls without writes", async (t) => {
  const { device } = await fixture(t, undefined, "B192")
  const start = device.requests.length
  device.reply({ id: 0, command: 0xe01c, data: new Uint8Array() }, [1])
  await setImmediate()
  assert.deepEqual(
    device.requests.slice(start).map((r) => r.command),
    [0xc068, 0xc01e, 0xc01f, 0xc04c, 0xc06c, 0xc069, 0xc04f, 0xc05a],
  )
})

test("case versions are explicit and setting updates re-read only matching products", async (t) => {
  for (const model of ["B173", "B155", "B181", "B190"] as const) {
    const { device, session } = await fixture(t, undefined, model)
    const start = device.requests.length
    session.readCaseVersion()
    for (const command of [0xe00b, 0xe00c]) device.reply({ id: 0, command, data: new Uint8Array() }, [])
    await setImmediate()
    await setTimeout(110)
    const expected = { B173: [0xc05c], B155: [0xc020], B181: [0xc017], B190: [] }
    assert.deepEqual(
      device.requests.slice(start).map((f) => f.command),
      expected[model],
    )
  }
})

test("late wake-up waits before querying full device state and populates ANC once ready", async (t) => {
  let input!: ReadableStreamDefaultController<Uint8Array>
  const decoder = new Decoder()
  const requests: Frame[] = []
  let awake = false
  let state: State = {}
  const port = Object.assign(new EventTarget(), {
    open: async () => {},
    close: async () => {},
    readable: new ReadableStream<Uint8Array>({
      start(controller) {
        input = controller
      },
    }),
    writable: new WritableStream<Uint8Array>({
      write(bytes) {
        const [request] = decoder.push(bytes)
        requests.push(request)
        if (!awake) return
        const data: Record<number, number[]> = {
          0xc007: [1, 6, 84],
          0xc042: [...new TextEncoder().encode("1.0.1.50")],
          0xc01e: [1, 1, 0],
          0xc01f: [0],
          0xc04f: [0, 0],
          0xc068: [0],
          0xc04c: [0],
          0xc06c: [1],
          0xc06d: [0, 0],
        }
        input.enqueue(encode(request.id, [request.command & 0x7fff, data[request.command] ?? [0]]))
      },
    }),
  }) as unknown as SerialPort
  const session = new Session(port, "B192")
  t.after(() => session.close())
  session.onData = (next) => {
    state = next
  }
  await session.start()
  await setImmediate()
  // While the device is still asleep, only identification reads are issued (never ANC/EQ).
  assert.deepEqual(
    requests.map((r) => r.command),
    [0xc007],
  )
  awake = true
  input.enqueue(encode(requests[0].id, [0x4007, [1, 6, 84]]))
  await setImmediate()
  assert.equal(state.anc, 1)
  assert.equal(state.eq, 0)
  assert.equal(state.studio, 0)
  assert.equal(state.precision, 1)
  assert.deepEqual(state.precisionBands, [])
  assert.equal(state.spatial, 0)
})

test("unanswered core reads are recovered automatically after startup", async (t) => {
  let dropAnc = true
  let input!: ReadableStreamDefaultController<Uint8Array>
  const decoder = new Decoder()
  const requests: Frame[] = []
  let state: State = {}
  const port = Object.assign(new EventTarget(), {
    open: async () => {},
    close: async () => {},
    readable: new ReadableStream<Uint8Array>({
      start(controller) {
        input = controller
      },
    }),
    writable: new WritableStream<Uint8Array>({
      write(bytes) {
        const [request] = decoder.push(bytes)
        requests.push(request)
        if (request.command === 0xc01e && dropAnc) {
          dropAnc = false
          return
        }
        const data: Record<number, number[]> = {
          0xc007: [1, 6, 90],
          0xc042: [49],
          0xc01e: [1, 2, 0],
          0xc01f: [0],
        }
        input.enqueue(encode(request.id, [request.command & 0x7fff, data[request.command] ?? [0]]))
      },
    }),
  }) as unknown as SerialPort
  const session = new Session(port, "B192")
  t.after(() => session.close())
  session.onData = (next) => {
    state = next
  }
  await session.start()
  const deadline = performance.now() + 2000
  while (state.anc === undefined && performance.now() < deadline) await setTimeout(25)
  assert.equal(state.anc, 2)
  assert.equal(requests.filter((r) => r.command === 0xc01e).length, 2)
})

test("reconnecting on the same port waits for the previous close and recovers transient open errors", async (t) => {
  const events: string[] = []
  let releaseClose!: () => void
  let opens = 0
  let input!: ReadableStreamDefaultController<Uint8Array>
  const makeStreams = () => ({
    readable: new ReadableStream<Uint8Array>({
      start(c) {
        input = c
      },
    }),
    writable: new WritableStream<Uint8Array>({
      write(bytes) {
        const [req] = new Decoder().push(bytes)
        input.enqueue(encode(req.id, [req.command & 0x7fff, req.command === 0xc007 ? [1, 6, 80] : [0]]))
      },
    }),
  })
  const port = Object.assign(new EventTarget(), makeStreams(), {
    open: async () => {
      opens++
      events.push("open:" + opens)
      if (opens === 2) throw new DOMException("busy", "NetworkError")
      Object.assign(port, makeStreams())
    },
    close: async () => {
      events.push("close:start")
      if (opens === 1) await new Promise<void>((r) => (releaseClose = r))
      events.push("close:end")
    },
  }) as unknown as SerialPort

  const first = new Session(port, "B192")
  await first.start()
  await setImmediate()
  const closing = first.close()
  await setImmediate()

  const second = new Session(port, "B192")
  t.after(() => second.close())
  const starting = second.start(async (error) => {
    return error instanceof DOMException && error.name === "NetworkError"
  })
  await setTimeout(20)
  // Second open must not start while first close is still in progress.
  assert.deepEqual(events, ["open:1", "close:start"])
  releaseClose()
  await Promise.all([closing, starting])
  assert.deepEqual(events, ["open:1", "close:start", "close:end", "open:2", "open:3"])
})

test("B192 flexEq writes main and precision curves together and verifies both via readback", async (t) => {
  let input!: ReadableStreamDefaultController<Uint8Array>
  const decoder = new Decoder()
  const requests: Frame[] = []
  const warnings: string[] = []
  let state: State = {}
  let mainBytes: number[] = []
  let precisionBytes: number[] = []
  const port = Object.assign(new EventTarget(), {
    open: async () => {},
    close: async () => {},
    readable: new ReadableStream<Uint8Array>({
      start(c) {
        input = c
      },
    }),
    writable: new WritableStream<Uint8Array>({
      write(bytes) {
        const [request] = decoder.push(bytes)
        requests.push(request)
        if (request.command === 0xf050) mainBytes = [...request.data]
        if (request.command === 0xf06d) precisionBytes = [...request.data]
        const data: Record<number, number[]> = {
          0xc007: [1, 6, 80],
          0xc042: [...new TextEncoder().encode("1.0.1.50")],
          0xc01e: [1, 1, 0],
          0xc01f: [0],
          0xc068: [0],
          0xc069: [0, 1],
          0xc04c: [1],
          0xc06c: [1],
          0xc04f: [0, 0],
          0xc04d: mainBytes.length ? mainBytes : [0, 0],
          0xc06d: precisionBytes.length ? precisionBytes : [0, 0],
        }
        input.enqueue(encode(request.id, [request.command & 0x7fff, data[request.command] ?? [0]]))
      },
    }),
  }) as unknown as SerialPort
  const session = new Session(port, "B192")
  t.after(() => session.close())
  session.onData = (next) => {
    state = next
  }
  session.onWarning = (w) => warnings.push(w)
  await session.start()
  await setImmediate()
  const before = requests.length
  session.change({
    flexEq: {
      bands: [{ gain: 3.5, frequency: 250, quality: 1 }],
      precision: [{ gain: 5.5, frequency: 8500, quality: 1.25 }],
    },
  })
  await setImmediate()
  assert.deepEqual(
    requests.slice(before).map((r) => r.command),
    [0xf050, 0xf06d, 0xc04d, 0xc06d],
  )
  assert.equal(new DataView(Uint8Array.from(mainBytes).buffer).getFloat32(2, true), -5)
  assert.equal(new DataView(Uint8Array.from(precisionBytes).buffer).getFloat32(2, true), -5)
  assert.deepEqual(state.bands, [{ gain: 3.5, frequency: 250, quality: 1 }])
  assert.deepEqual(state.precisionBands, [{ gain: 5.5, frequency: 8500, quality: 1.25 }])
  assert.deepEqual(warnings, [])
})
