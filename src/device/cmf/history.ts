import { workouts, Tracks } from "./workouts.ts"
import { records, type RecordKind } from "../watchData.ts"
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
  sleepSeconds?: number
  metrics: Partial<Record<Metric, { sum: number; count: number }>>
}
export class History {
  private tracks?: Tracks
  constructor(includeRoutes = false) {
    if (includeRoutes) this.tracks = new Tracks()
  }
  private sessions = new Map<number, ReturnType<typeof workouts>[number]>()
  get workouts() {
    return (this.tracks ?? new Tracks()).match([...this.sessions.values()])
  }
  private days = new Map<string, Day>()
  private seen = new Set<string>()
  skipped = 0
  get count() {
    return this.seen.size + this.sessions.size
  }
  get rows() {
    return [...this.days.values()].sort((a, b) => b.date.localeCompare(a.date))
  }
  add({ family, command, body }: Packet, id: WatchModel["id"]) {
    if (family === 0xffff && command === 0xa05a) {
      if (this.tracks) {
        if (!body.length || body.length % 12) this.skipped++
        else this.tracks.add(body)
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
    const kind = kinds.get(family)
    if (command !== 1 || !kind) return
    if ((kind === "stress" && id === "D399") || (kind === "activity" && id === "D395")) {
      this.skipped++
      return
    }
    const size = kind === "sleep" ? body.length : kind === "activity" ? 32 : kind === "rest" ? 5 : 8
    if (!size || body.length % size) {
      this.skipped++
      return
    }
    for (let i = 0; i < body.length; i += size) {
      let rec
      try {
        rec = records(kind, new DataView(body.buffer, body.byteOffset + i, size))
      } catch {
        this.skipped++
        continue
      }
      const key = kind + rec.start
      if (this.seen.has(key)) continue
      const time = new Date(1000 * rec.end)
      const date = new Date(+time - time.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
      if (this.seen.size >= 50000 || (!this.days.has(date) && this.days.size >= 365))
        throw Error("Historique trop long.")
      const day: Day = this.days.get(date) ?? { date, metrics: {} }
      if (rec.kind === "activity") {
        day.steps = (day.steps ?? 0) + rec.steps
        day.metres = (day.metres ?? 0) + rec.metres
        day.kcal = (day.kcal ?? 0) + rec.kcal
      } else if (rec.kind === "sleep") {
        day.sleepSeconds = (day.sleepSeconds ?? 0) + rec.totals[0] + rec.totals[1] + rec.totals[2]
      } else {
        const metric = (day.metrics[rec.kind] ??= { sum: 0, count: 0 })
        metric.sum += rec.average
        metric.count++
      }
      this.seen.add(key)
      this.days.set(date, day)
    }
  }
}
