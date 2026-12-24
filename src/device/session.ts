import { sameControls } from "./gesturePlan.ts"
import { observation } from "./diagnostics.ts"
import { available, ring, ringState } from "./finder.ts"
import { Multipoint } from "./multipoint.ts"
import { Decoder, encode, type Request } from "./protocol.ts"
import { profile, versionAllows, stickNoiseReduction, type Model } from "./models.ts"
import { decode, dualRestriction, queries, update, type State, type Change } from "./settings.ts"

export type Preview = Pick<State, "anc" | "eq" | "bass">

export type Progress = { opened: boolean; sent: number; bytes: number; frames: number }

export type Timings = {
  connection?: number
  sound?: { control: keyof Preview; sent: number; confirmed?: number }
}
type Job = { read: number; change: Change; requested: number }

const versionedReads: Partial<Record<number, string>> = {
  0xc027: "dual",
  0xc04c: "advanced",
  0xc05a: "soundProfile",
  0xc061: "adapterVolume",
  0xc078: "moreVolume",
}

const closingPorts = new WeakMap<SerialPort, Promise<void>>()

function closePort(port: SerialPort) {
  const previous = closingPorts.get(port)
  const closing = Promise.resolve(previous)
    .then(() => port.close())
    .catch(() => {})
    .finally(() => {
      if (closingPorts.get(port) === closing) closingPorts.delete(port)
    })
  closingPorts.set(port, closing)
  return closing
}

const optionalReads = new Set([0xc06b, 0xc01c, 0xc00c, 0xc00d])

export class Session {
  readonly multipoint = new Multipoint(() => this.pump())
  private model: Model
  private port: SerialPort
  private reader?: ReadableStreamDefaultReader<Uint8Array>
  private reading?: Promise<void>
  private closing?: Promise<void>
  private abortOpen = new AbortController()
  private locate?: { position: number; phase: "queued" | "active" | "stop" }
  private ringTimer?: number
  private fitTimer?: number
  private fitQueued = false
  private reads = new Set<number>()
  private answered = new Set<number>()
  private slowReads = new Set<number>()
  private recoveryTimer?: number
  private recoveryPass = 0
  private eventTimers = new Map<number, number>()
  private changes: Job[] = []
  private running?: Promise<void>
  private waiting?: { command: number; id: number; finish: (data?: Uint8Array) => void }
  private revisions = new Map<keyof State, number>()
  private issued = new Map<number, number>()
  private latest = new Map<number, number>()
  private echoedIds = new Set<number>()
  private preview: Preview = {}
  private started = 0
  private timings: Timings = {}
  private closed = false
  private id = 0
  private state: State = {}
  private timer?: number
  private timeout?: number
  private ready = false
  private progress: Progress = { opened: false, sent: 0, bytes: 0, frames: 0 }
  private retry?: number
  private writer?: WritableStreamDefaultWriter<Uint8Array>
  observe?: (code: number, result: ReturnType<typeof observation>) => void
  onProgress: (progress: Progress) => void = () => {}
  private handleDisconnect = () => this.lost()
  onData: (state: State, pending: Preview, timings: Timings) => void = () => {}
  onLost: () => void = () => {}
  onWarning: (message: string) => void = () => {}

  constructor(port: SerialPort, model: Model) {
    this.port = port
    this.model = model
  }
  async start(retryOpen?: (error: unknown, signal?: AbortSignal) => Promise<boolean>) {
    this.started = performance.now()
    this.port.addEventListener("disconnect", this.handleDisconnect)
    this.timeout = window.setTimeout(() => this.lost(), 10000)
    for (;;) {
      const prior = closingPorts.get(this.port)
      if (prior) await prior
      if (this.closed) return
      try {
        if (this.port.readable?.locked || this.port.writable?.locked)
          throw new DOMException("Port déjà ouvert", "InvalidStateError")
        await this.port.open({ baudRate: 9600, bufferSize: 2048 })
        break
      } catch (error) {
        if (this.closed || !retryOpen) throw error
        const stale =
          error instanceof DOMException &&
          error.name === "InvalidStateError" &&
          !this.port.readable?.locked &&
          !this.port.writable?.locked
        if (!(await retryOpen(error, this.abortOpen.signal))) throw error
        if (this.closed) return
        if (stale) await closePort(this.port)
      }
    }
    if (this.closed) {
      await closePort(this.port)
      return
    }
    clearTimeout(this.timeout)
    this.timeout = window.setTimeout(() => this.lost(), 10000)
    this.progress.opened = true
    this.onProgress({ ...this.progress })
    this.reader = this.port.readable!.getReader()
    this.reading = this.listen(this.reader)
    // Wake the link with lightweight read-only identification queries before
    // requesting full device state so a cold RFCOMM channel does not drop them.
    this.reads.add(0xc007)
    this.reads.add(0xc042)
    this.pump()
    // A freshly paired device can miss the first messages while waking up.
    // Retry only read-only identification requests, never user actions.
    this.retry = window.setInterval(() => {
      if (this.closed || this.ready) return
      this.reads.add(0xc007)
      this.reads.add(0xc042)
      this.pump()
    }, 2000)
    // A silent Bluetooth drop doesn't always close the stream.
    this.timer = window.setInterval(() => {
      this.timeout = window.setTimeout(() => this.lost(), 10000)
      this.checkLink()
    }, 60000)
  }

  private checkLink() {
    this.reads.add(this.state.firmware ? 0xc042 : 0xc007)
    if (this.state.night === 1 && this.state.nightMinutes) this.reads.add(0xc072)
    this.pump()
  }

  // An event is only a hint. Batch bursts and only repeat a read already
  // issued for this model. A refresh or a write verification can satisfy it.
  private recheck(command: number) {
    if (
      !this.ready ||
      !this.latest.has(command) ||
      this.reads.has(command) ||
      this.eventTimers.has(command)
    )
      return
    const timer = window.setTimeout(() => {
      this.eventTimers.delete(command)
      this.reads.add(command)
      this.pump()
    }, 80)
    this.eventTimers.set(command, timer)
  }

  private queueStartupReads() {
    for (const command of queries(this.model, this.state.firmware)) {
      if (!this.answered.has(command)) this.reads.add(command)
    }
    if (this.model === "B157" && stickNoiseReduction(this.state.firmware) && !this.answered.has(0xc01e))
      this.reads.add(0xc01e)
  }

  private missingCoreReads() {
    const missing = queries(this.model, this.state.firmware).filter(
      (command) => !optionalReads.has(command) && !this.answered.has(command),
    )
    if (this.model === "B157" && stickNoiseReduction(this.state.firmware) && !this.answered.has(0xc01e))
      missing.push(0xc01e)
    if (this.state.advanced === 1 && !this.answered.has(0xc04d)) missing.push(0xc04d)
    if (this.state.precision === 1 && !this.answered.has(0xc06d)) missing.push(0xc06d)
    return missing.filter((command) => {
      const key = versionedReads[command]
      return !key || versionAllows(this.model, this.state.firmware, key)
    })
  }

  private scheduleRecovery() {
    if (this.closed || !this.ready || this.recoveryTimer || this.recoveryPass >= 2) return
    if (!this.missingCoreReads().length) return
    const delay = this.recoveryPass === 0 ? 700 : 1800
    this.recoveryTimer = window.setTimeout(() => {
      this.recoveryTimer = undefined
      if (this.closed || !this.ready) return
      this.recoveryPass++
      const missing = this.missingCoreReads()
      if (!missing.length) return
      for (const command of missing) {
        this.slowReads.add(command)
        this.reads.add(command)
      }
      this.pump()
    }, delay)
  }

  refresh() {
    clearTimeout(this.recoveryTimer)
    this.recoveryTimer = undefined
    this.recoveryPass = 0
    for (const command of queries(this.model, this.state.firmware)) this.reads.add(command)
    if (this.model === "B157" && stickNoiseReduction(this.state.firmware)) this.reads.add(0xc01e)
    if (this.state.advanced === 1) this.reads.add(0xc04d)
    if (this.state.precision === 1) this.reads.add(0xc06d)
    this.pump()
  }

  readCaseVersion() {
    if (this.closed || !this.ready || this.model !== "B173" || this.waiting?.command === 0xc05c) return
    this.reads.add(0xc05c)
    this.pump()
  }

  find(position: number) {
    if (!this.ready || this.closed || this.locate || !available(this.model, this.state, position)) return
    this.locate = { position, phase: "queued" }
    this.state.finder = { position, message: "Demande en attente…" }
    this.ringTimer = window.setTimeout(() => this.stopFinding(), 8000)
    this.publish()
    this.pump()
  }

  stopFinding() {
    if (!this.locate || this.closed) return
    clearTimeout(this.ringTimer)
    if (this.locate.phase === "queued") {
      this.locate = undefined
      delete this.state.finder
    } else {
      this.locate.phase = "stop"
      this.state.finder = { position: this.locate.position, message: "Arrêt demandé…" }
      this.pump()
    }
    this.publish()
  }

  private async locateStep(job: NonNullable<Session["locate"]>) {
    const { position, phase } = job
    const start = phase === "queued"
    if (start && !available(this.model, this.state, position)) return this.stopFinding()
    if (start) job.phase = "active"
    const status = (message: string) => {
      this.state.finder = { position, message }
      this.publish()
    }
    status(start ? "Sonnerie demandée…" : "Arrêt demandé…")
    await this.exchange(ring(position, start))
    if (this.closed || (start && job.phase === "stop")) return
    const reply = await this.exchange([0xc002], 300)
    if (this.closed || (start && job.phase === "stop")) return
    const ringing = reply && ringState(reply, position)
    if (start) {
      status(ringing ? "Sonnerie confirmée" : "Sonnerie non confirmée")
    } else if (ringing === false) {
      this.locate = undefined
      this.state.finder = { message: "Arrêt confirmé" }
      this.publish()
    } else {
      // Keep Stop available if the device did not confirm the end.
      job.phase = "active"
      status("Arrêt non confirmé. Gardez l’appareil éloigné et réessayez.")
      this.onWarning("Arrêt de la sonnerie non confirmé.")
    }
  }

  private get locatePending() {
    return this.locate && this.locate.phase !== "active"
  }

  testFit() {
    if (this.locate) return
    if (!this.ready || this.closed || !profile(this.model).fitTest || this.state.fit === "running")
      return
    this.fitQueued = true
    this.state.fit = "running"
    this.publish()
    this.pump()
  }

  change(change: Change) {
    if (this.closed) return
    const requested = performance.now()
    const job = update(this.model, this.state, change)
    const key = Object.keys(job.patch)[0] as keyof State
    // Changes to a single sound control supersede unsent taps. Gestures and
    // device switches have dependencies and must retain their original order.
    if (key === "anc" || key === "eq" || key === "bass") {
      this.changes = this.changes.filter((next) => next.read !== job.read)
      Object.assign(this.preview, job.patch)
      this.publish()
    }
    this.changes.push({ read: job.read, change, requested })
    this.pump()
  }

  private publish() {
    if (!this.closed && this.ready)
      this.onData({ ...this.state, ...this.preview }, { ...this.preview }, this.timings)
  }

  private pump() {
    if (this.closed || this.running) return
    this.running = this.drain()
      .catch(() => this.lost())
      .finally(() => {
        this.running = undefined
        if (
          this.locatePending ||
          this.fitQueued ||
          this.changes.length ||
          this.multipoint.queued ||
          this.reads.size
        )
          this.pump()
      })
  }

  private async drain() {
    while (!this.closed) {
      if (this.locate && this.locatePending) {
        await this.locateStep(this.locate)
        continue
      }
      if (this.fitQueued) {
        this.fitQueued = false
        this.fitTimer = window.setTimeout(() => {
          this.state.fit = "timeout"
          this.publish()
        }, 16000)
        await this.exchange([0xf014, [1]])
        continue
      }
      const job = this.changes.shift()
      if (job) {
        this.reads.delete(job.read)
        await this.apply(job)
        continue
      }
      const sourceRequest = this.multipoint.next()
      if (sourceRequest) {
        if (this.state.dual && profile(this.model, this.state.firmware).dual) {
          await this.exchange(sourceRequest, 450)
          this.multipoint.sent(sourceRequest)
        } else this.multipoint.close()
        continue
      }
      const next = this.reads.values().next()
      if (next.done) {
        this.scheduleRecovery()
        return
      }
      this.reads.delete(next.value)
      const slow = this.slowReads.delete(next.value)
      const key = versionedReads[next.value]
      if (key && !versionAllows(this.model, this.state.firmware, key)) continue
      const timeout = !this.ready ? 250 : slow ? 350 : 120
      await this.exchange(this.readRequest(next.value), timeout)
    }
  }

  private async apply({ change, read, requested }: Job) {
    if (change.gestureBatch) {
      // A bulk update may have waited behind individual changes. Require a
      // fresh, valid report and recompute the reviewed diff in update().
      const before = this.revisions.get("gestures")
      await this.exchange([0xc018], 350)
      if (this.closed) return
      if (this.revisions.get("gestures") === before) {
        this.onWarning("Lecture des gestes impossible. Aucun changement envoyé.")
        return
      }
    }
    // A previous command may have enabled a mutually exclusive mode.
    let setting: ReturnType<typeof update>
    try {
      setting = update(this.model, this.state, change)
    } catch {
      for (const key of ["anc", "eq", "bass"] as const) {
        if (change[key] !== undefined) delete this.preview[key]
      }
      this.publish()
      this.onWarning("Réglage ignoré. L’état de l’appareil a changé.")
      return
    }
    const { write, patch, extra } = setting
    const { gesture } = change
    const key = Object.keys(patch)[0] as keyof State
    const replaced = () =>
      this.closed || (!gesture && !change.gestureBatch && this.changes.some((job) => job.read === read))
    const sent = Math.round(performance.now() - requested)
    await this.exchange(write)
    if (replaced()) return
    if (extra) {
      this.reads.delete(extra.read)
      await this.exchange(extra.write)
      if (replaced()) return
    }
    // A write acknowledgement only means the command was received. Confirm
    // the actual value. Retry the read once if the firmware hasn't applied it.
    let confirmed = false
    for (const timeout of [135, 350]) {
      const before = this.revisions.get(key)
      await this.exchange(this.readRequest(read), timeout)
      if (replaced()) return
      if (
        this.revisions.get(key) !== before &&
        (patch.night === undefined ||
          (patch.night === this.state.night && patch.nightMinutes === this.state.nightMinutes)) &&
        (change.gestureBatch
          ? sameControls(patch.gestures!, this.state.gestures)
          : gesture
            ? this.state.gestures?.some(
                (g) =>
                  g.side === gesture.side &&
                  g.common === gesture.common &&
                  g.type === gesture.type &&
                  g.action === gesture.action,
              )
            : (patch.bass?.enabled === false && this.state.bass?.enabled === false) ||
              JSON.stringify(this.state[key]) === JSON.stringify(patch[key]))
      ) {
        confirmed = true
        break
      }
      if (timeout === 135) await new Promise((resolve) => setTimeout(resolve, 65))
      if (replaced()) return
    }
    if (confirmed && extra) {
      let extraConfirmed = false
      for (const timeout of [135, 350]) {
        const before = this.revisions.get(extra.key)
        await this.exchange(this.readRequest(extra.read), timeout)
        if (replaced()) return
        if (
          this.revisions.get(extra.key) !== before &&
          JSON.stringify(this.state[extra.key]) === JSON.stringify(patch[extra.key])
        ) {
          extraConfirmed = true
          break
        }
        if (timeout === 135) await new Promise((resolve) => setTimeout(resolve, 65))
        if (replaced()) return
      }
      confirmed = extraConfirmed
    }
    if (key === "anc" || key === "eq" || key === "bass") {
      delete this.preview[key]
      this.timings = {
        ...this.timings,
        sound: {
          control: key,
          sent,
          confirmed: confirmed ? Math.round(performance.now() - requested) : undefined,
        },
      }
    }
    this.publish()
    if (!confirmed)
      this.onWarning(
        change.gestureBatch
          ? "Gestes non confirmés. Vérifiez les valeurs sur l’appareil."
          : "Réglage non confirmé. Retour à la dernière valeur reçue.",
      )
  }

  private readRequest(command: number): Request {
    if (this.model === "B157" && command === 0xc01e) return [command, [3]]
    return command === 0xc04d || command === 0xc06d ? [command, [255]] : [command]
  }
  private async exchange(request: Request, timeout = 120) {
    const writer = this.port.writable!.getWriter()
    this.writer = writer
    const id = (this.id = (this.id % 255) + 1)
    const command = request[0]
    clearTimeout(this.eventTimers.get(command))
    this.eventTimers.delete(command)
    this.issued.set(id, command)
    this.latest.set(command, id)
    // Arm before write(): a reply can arrive before the write promise settles.
    // Start the response timeout only after write() flushes to the serial port.
    let timer: ReturnType<typeof setTimeout> | undefined
    let settled = false
    const response = new Promise<Uint8Array | undefined>((resolve) => {
      const finish = (data?: Uint8Array) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        if (this.waiting?.id === id) this.waiting = undefined
        resolve(data)
      }
      this.waiting = { command, id, finish }
    })
    try {
      await writer.write(encode(id, request))
      if (!this.closed && !this.ready) {
        this.progress.sent++
        this.onProgress({ ...this.progress })
      }
      if (!settled && !this.closed) {
        timer = setTimeout(() => {
          if (this.waiting?.id === id) this.waiting.finish()
        }, timeout)
      } else if (!settled) {
        this.waiting?.finish()
      }
    } catch (error) {
      this.waiting?.finish()
      throw error
    } finally {
      writer.releaseLock()
      this.writer = undefined
    }
    return response
  }

  private async listen(reader: ReadableStreamDefaultReader<Uint8Array>) {
    const decoder = new Decoder()
    try {
      while (!this.closed) {
        const { value, done } = await reader.read()
        if (done) break
        const frames = decoder.push(value)
        if (!this.ready && !this.closed) {
          this.progress.bytes += value.length
          this.progress.frames += frames.length
          this.onProgress({ ...this.progress })
        }
        for (const frame of frames) {
          if (this.closed) break
          const command = frame.command | 0x8000
          // Ignore a late reply to an older request for the same property.
          // Some models do not echo IDs. Their data is accepted, but does not
          // shorten the timeout for a different request.
          if (
            this.echoedIds.size > 1 &&
            this.issued.get(frame.id) === command &&
            this.latest.get(command) !== frame.id
          )
            continue
          const waiting = this.waiting
          if (waiting?.command === command && frame.id === waiting.id) {
            if (this.echoedIds.size < 2) this.echoedIds.add(frame.id)
            waiting.finish(frame.data)
          }
          if (command >= 0xc000 && command < 0xd000 && (frame.data.length > 0 || this.ready))
            this.answered.add(command)
          if (
            command === 0xc028 &&
            waiting?.command === command &&
            (frame.id === waiting.id || !frame.id)
          )
            this.multipoint.receive(frame.data)
          if (command === 0xe00b && this.model === "B181") this.recheck(0xc017)
          if (command === 0xe00c && this.model === "B155") this.recheck(0xc020)
          if (command === 0xe005) this.recheck(0xc041)
          if (command === 0xe019 && frame.data.length === 1 && frame.data[0] <= 1) this.recheck(0xc05a)
          if (command === 0xe00e && frame.data.length === 8) this.multipoint.onEvent()
          if (command === 0xe025 && this.model === "B192") {
            this.reads.add(0xc06b)
            this.pump()
          }
          if (command === 0xe006 && profile(this.model).dual) {
            this.multipoint.onEvent()
            this.reads.add(0xc027)
            this.pump()
          }
          const patch = decode(frame, this.state, this.model)
          if (this.observe && command >= 0xc000 && command < 0xd000 && this.latest.has(command))
            this.observe(command, observation(command, patch))
          if (("dual" in patch && !patch.dual) || dualRestriction(patch)) this.multipoint.close()
          if (Object.keys(patch).length) {
            for (const key of Object.keys(patch) as (keyof State)[]) {
              if (patch[key] !== undefined) this.revisions.set(key, (this.revisions.get(key) ?? 0) + 1)
            }
            if (this.model === "B157" && stickNoiseReduction(patch.firmware)) this.reads.add(0xc01e)
            if (
              patch.firmware &&
              patch.firmware !== this.state.firmware &&
              versionAllows(this.model, patch.firmware, "adapterVolume")
            )
              this.reads.add(0xc061)
            if (patch.fit) clearTimeout(this.fitTimer)
            // Flat EQ is switched on the earcup. Its transition can invalidate
            // cached EQ, detail and noise-control values even without a UI write.
            if (command === 0xe01c && patch.studio !== undefined && patch.studio !== this.state.studio) {
              for (const code of [0xc068, 0xc01e, 0xc01f, 0xc04c, 0xc06c, 0xc069, 0xc04f, 0xc05a])
                this.reads.add(code)
            }
            if (patch.eq !== undefined) {
              const eq = profile(this.model)
              if (patch.eq === eq.customMode) this.reads.add(0xc044)
              else {
                // Remember only presets actually reported by this device, never optimistic taps.
                if (eq.presetIds.includes(patch.eq)) patch.lastPreset = patch.eq
                delete this.state.filters
                delete this.state.gains
              }
            }
            if (patch.precision === 1) this.reads.add(0xc06d)
            if (patch.precision === 0) delete this.state.precisionBands
            if (patch.advanced === 1) {
              this.reads.add(0xc04d)
              if (this.model === "B192" && (this.state.precision === 1 || patch.precision === 1))
                this.reads.add(0xc06d)
            }
            if (patch.advanced === 0) delete this.state.bands
            if (patch.anc && patch.anc < 5 && !patch.lastAnc) patch.lastAnc = patch.anc
            this.state = { ...this.state, ...patch }
            if (patch.firmware || (patch.battery && Object.keys(patch.battery).length > 0)) {
              clearTimeout(this.timeout)
              clearInterval(this.retry)
              if (!this.ready) {
                this.timings = { connection: Math.round(performance.now() - this.started) }
                this.ready = true
                this.queueStartupReads()
              }
            }
            this.publish()
            // Late replies may enqueue follow-up reads after the initial queue emptied.
            if (this.reads.size) this.pump()
          }
        }
      }
    } catch {
      /* A device may be disconnected at any time. */
    } finally {
      reader.releaseLock()
      this.lost()
    }
  }
  private lost() {
    if (this.closed) return
    void this.close()
    this.onLost()
  }
  close(): Promise<void> {
    if (this.closing) return this.closing
    this.closed = true
    this.abortOpen.abort()
    const task = this.shutdown().finally(() => {
      if (closingPorts.get(this.port) === task) closingPorts.delete(this.port)
    })
    this.closing = task
    closingPorts.set(this.port, task)
    return task
  }
  private async shutdown() {
    clearTimeout(this.recoveryTimer)
    this.recoveryTimer = undefined
    for (const timer of this.eventTimers.values()) clearTimeout(timer)
    this.eventTimers.clear()
    clearTimeout(this.ringTimer)
    if (this.locate && this.locate.phase !== "queued" && this.port.writable) {
      // Queue one last stop behind any pending write before releasing the port.
      const ownsLock = !this.writer
      const writer = this.writer ?? this.port.writable.getWriter()
      try {
        await Promise.race([
          writer.write(encode((this.id % 255) + 1, ring(this.locate.position, false))),
          new Promise((resolve) => setTimeout(resolve, 300)),
        ])
      } catch {
        /* The transport may already be gone. */
      } finally {
        if (ownsLock) writer.releaseLock()
      }
    }
    this.multipoint.close()
    this.port.removeEventListener("disconnect", this.handleDisconnect)
    clearTimeout(this.fitTimer)
    clearInterval(this.timer)
    clearInterval(this.retry)
    void this.writer?.abort().catch(() => {})
    clearTimeout(this.timeout)
    this.waiting?.finish()
    await this.reader?.cancel().catch(() => {})
    await Promise.all([this.reading, this.running])
    if (this.progress.opened) await this.port.close().catch(() => {})
  }
}
