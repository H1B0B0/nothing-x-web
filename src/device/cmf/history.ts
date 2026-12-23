import { workouts, Tracks } from "./workouts.ts"
import { records, type RecordKind } from "../watchData.ts"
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
  sleepSeconds?: number
  sleep?: { start: number; end: number; totals: number[] }[]
  metrics: Partial<Record<Metric, { sum: number; count: number; min: number; max: number }>>
}
export class History {
  private tracks?: Tracks
  private pulse = new Map<number, number>()
  private model?: WatchModel["id"]
  coachEntries?: number
  latestPulse?: { time: number; bpm: number }
  constructor(includeRoutes = false) {
    if (includeRoutes) this.tracks = new Tracks()
  }
  private sessions = new Map<number, ReturnType<typeof workouts>[number]>()
  get workouts() {
    return (this.tracks ?? new Tracks()).match([...this.sessions.values()], this.pulse)
  }
  private days = new Map<string, Day>()
  private seen = new Set<string>()
  skipped = 0
  get count() {
    return this.seen.size + this.sessions.size + this.pulse.size
  }
  get rows() {
    return [...this.days.values()].sort((a, b) => b.date.localeCompare(a.date))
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
    if (command !== 1 || !kind) return
    const size = kind === "sleep" ? body.length : kind === "activity" ? 32 : kind === "rest" ? 5 : 8
    if (!size || body.length % size || (id === "D399" && kind === "activity" && body.length > 192)) {
      this.skipped++
      return
    }
    for (let i = 0; i < body.length; i += size) {
      let rec
      try {
        const view = new DataView(body.buffer, body.byteOffset + i, size)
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
      if (workoutHr && rec.kind === "hr") {
        if (this.pulse.size >= 50000 && !this.pulse.has(rec.start)) throw Error("Historique trop long.")
        this.pulse.set(rec.start, rec.average)
        continue
      }
      const key = kind + rec.start
      if (this.seen.has(key)) continue
      // Only 0053 carries ordinary manual/automatic readings. Workout
      // samples were handled above, and resting pulse has its own record.
      if (rec.kind === "hr") {
        const bpm = rec.values[0]
        if (bpm < 30 || bpm > 240 || rec.start * 1000 > Date.now()) {
          this.skipped++
          continue
        }
        if (!this.latestPulse || rec.start > this.latestPulse.time)
          this.latestPulse = { time: rec.start, bpm }
      }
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
        sessions.push({ start: rec.start, end: rec.end, totals: rec.totals })
        day.sleepSeconds = (day.sleepSeconds ?? 0) + rec.totals[0] + rec.totals[1] + rec.totals[2]
      } else {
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
