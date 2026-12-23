import { workouts, Tracks } from "./workouts.ts"
import { records, type RecordKind, type SleepSession } from "../watchData.ts"
import { activity, coachCount } from "./measurements.ts"
import type { Packet } from "./frames.ts"
import type { WatchModel } from "../watchModels.ts"

const kinds = new Map<number, RecordKind>([
  [0x53, "hr"],
  [0x55, "oxygen"],
  [0x56, "activity"],
  [0x58, "sleep"],
  [0x9d, "stress"],
  [0xda, "rest"],
])
type Metric = "hr" | "rest" | "oxygen" | "stress"
type Day = {
  date: string
  steps?: number
  metres?: number
  kcal?: number
  standing?: number
  total?: number
  activityTime?: number
  pulse?: Array<{ time: number; bpm: number }>
  sleepSeconds?: number
  sleep?: SleepSession[]
  metrics: Partial<Record<Metric, { sum: number; count: number; min: number; max: number }>>
}

// D398 00DA may use a byte or a little-endian word after the timestamp.
// Multiples of 40 fit both widths. Require one consistent layout for the
// entire packet before allowing any of its samples into a daily average.
function restingWidth(body: Uint8Array) {
  const view = new DataView(body.buffer, body.byteOffset, body.length)
  const now = Date.now() / 1000
  function matches(width: 5 | 8) {
    if (!body.length || body.length % width) return false
    for (let i = 0; i < body.length; i += width) {
      const time = view.getUint32(i, true)
      const bpm = width === 5 ? body[i + 4] : view.getUint32(i + 4, true)
      if (time < 1672531200 || time > now || bpm < 30 || bpm > 200) return false
    }
    return true
  }
  const compact = matches(5)
  if (compact === matches(8)) return 0
  return compact ? 5 : 8
}

export class History {
  private tracks?: Tracks
  private pulse = new Map<number, number>()
  private model?: WatchModel["id"]
  coachEntries?: number
  latestPulse?: { time: number; bpm: number }
  constructor(includeRoutes = false) {
    this.startTransfer(includeRoutes)
  }
  startTransfer(includeRoutes: boolean) {
    // Coordinates belong only to the transfer that explicitly requested them.
    this.tracks = includeRoutes ? new Tracks() : undefined
  }
  private sessions = new Map<number, ReturnType<typeof workouts>[number]>()
  get workouts() {
    return (this.tracks ?? new Tracks()).match([...this.sessions.values()], this.pulse)
  }
  private days = new Map<string, Day>()
  private phaseCount = 0
  private seen = new Set<string>()
  skipped = 0
  get count() {
    return this.seen.size + this.sessions.size + this.pulse.size
  }
  get rows() {
    const days = [...this.days.values()].sort((a, b) => b.date.localeCompare(a.date))
    for (const day of days) day.pulse?.sort((a, b) => a.time - b.time)
    return days
  }
  add({ family, command, body }: Packet, id: WatchModel["id"]) {
    if (this.model && id !== this.model) throw Error("La montre a changé.")
    this.model = id
    if (family === 0xffff && command === 0xa05a) {
      if (this.tracks) {
        if (!body.length || body.length % 12) this.skipped++
        else this.tracks.add(body)
      }
      return
    }
    if (id === "D399" && family === 0xffff && command === 0xa0c1) {
      try {
        this.coachEntries = coachCount(body)
      } catch {
        this.skipped++
      }
      return
    }
    if (command === 1 && (family === 0x57 || family === 0x160)) {
      let rows
      try {
        rows = workouts(family, body)
      } catch {
        this.skipped++
        return
      }
      for (const row of rows) {
        if (!this.sessions.has(row.start) && this.sessions.size >= 1000)
          throw Error("Historique trop long.")
        if (!this.sessions.has(row.start) || row.extra) this.sessions.set(row.start, row)
      }
      return
    }
    const workoutHr = family === 0xe0
    const kind = workoutHr ? "hr" : kinds.get(family)
    if (command !== 1 || !kind) return false
    const restSize = kind === "rest" && id === "D398" ? restingWidth(body) : 5
    const size =
      kind === "sleep" ? body.length : kind === "activity" ? 32 : kind === "rest" ? restSize : 8
    if (!size || body.length % size || (id === "D399" && kind === "activity" && body.length > 192)) {
      this.skipped++
      return
    }
    for (let i = 0; i < body.length; i += size) {
      let rec
      try {
        // After full u32 validation the upper three bytes are known to be
        // zero. Use the same five-byte resting sample reader for both forms.
        const view = new DataView(body.buffer, body.byteOffset + i, kind === "rest" ? 5 : size)
        if (kind === "activity") rec = { kind: "activity" as const, ...activity(id, view) }
        else {
          const sample = records(kind, view)
          if (sample.kind === "activity") throw Error()
          rec = sample
        }
      } catch {
        this.skipped++
        continue
      }
      if (rec.kind === "hr") {
        const bpm = rec.values[0]
        if (bpm < 30 || bpm > 240 || rec.start * 1000 > Date.now()) {
          this.skipped++
          continue
        }
        if (workoutHr) {
          if (this.pulse.size >= 50000 && !this.pulse.has(rec.start))
            throw Error("Historique trop long.")
          this.pulse.set(rec.start, bpm)
          continue
        }
      }
      const key = kind + rec.start
      if (this.seen.has(key)) continue
      // Only ordinary 0053 samples can update the latest pulse.
      if (rec.kind === "hr" && (!this.latestPulse || rec.start > this.latestPulse.time))
        this.latestPulse = { time: rec.start, bpm: rec.values[0] }
      const time = new Date(1000 * (rec.kind === "activity" ? rec.start : rec.end))
      const date = new Date(+time - time.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
      if (this.seen.size >= 50000 || (!this.days.has(date) && this.days.size >= 365))
        throw Error("Historique trop long.")
      const day: Day = this.days.get(date) ?? { date, metrics: {} }
      if (rec.kind === "activity") {
        // The same daily counter can be pushed with a later timestamp.
        if (!day.activityTime || rec.start > day.activityTime) {
          day.steps = rec.steps
          day.metres = rec.metres
          day.kcal = rec.kcal
          day.standing = rec.standing
          day.total = rec.total
          day.activityTime = rec.start
        }
      } else if (rec.kind === "sleep") {
        const sessions = (day.sleep ??= [])
        const { start, end } = rec
        if (sessions.length >= 96 || sessions.some((s) => start < s.end && end > s.start)) {
          this.skipped++
          continue
        }
        const session: SleepSession = { start: rec.start, end: rec.end, totals: rec.totals }
        if (rec.phases && this.phaseCount + rec.phases.length <= 50000) {
          session.phases = rec.phases
          this.phaseCount += rec.phases.length
        }
        sessions.push(session)
        day.sleepSeconds = (day.sleepSeconds ?? 0) + rec.totals[0] + rec.totals[1] + rec.totals[2]
      } else {
        if (rec.kind === "hr") {
          const samples = (day.pulse ??= [])
          samples.push({ time: rec.start, bpm: rec.values[0] })
        }
        const metric = (day.metrics[rec.kind] ??= {
          sum: 0,
          count: 0,
          min: rec.average,
          max: rec.average,
        })
        metric.sum += rec.average
        metric.count++
        metric.min = Math.min(metric.min, rec.average)
        metric.max = Math.max(metric.max, rec.average)
      }
      this.seen.add(key)
      this.days.set(date, day)
    }
  }
}
