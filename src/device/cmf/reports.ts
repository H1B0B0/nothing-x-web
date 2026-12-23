import type { History } from "./history.ts"

type Days = History["rows"]
type Day = Days[number]
export const metrics = {
  steps: ["Pas", "pas"],
  kcal: ["Calories actives", "kcal"],
  metres: ["Distance", "m"],
  sleep: ["Sommeil", "min"],
  hr: ["Pouls moyen", "bpm"],
  rest: ["Pouls au repos", "bpm"],
  oxygen: ["SpO₂ moyenne", "%"],
  stress: ["Stress moyen", ""],
} as const
export type Metric = keyof typeof metrics

function value(row: Day, key: Metric) {
  switch (key) {
    case "steps":
    case "kcal":
    case "metres":
      return row[key]
    case "sleep":
      return row.sleepSeconds === undefined ? undefined : row.sleepSeconds / 60
    default: {
      const reading = row.metrics[key]
      return reading && reading.sum / reading.count
    }
  }
}

export function availableMetrics(rows: Days) {
  return (Object.keys(metrics) as Metric[]).filter((key) =>
    rows.some((row) => value(row, key) !== undefined),
  )
}

// Day keys already represent local dates. Advance the calendar in UTC to
// avoid losing or repeating a date when the device changes UTC offset.
export function trend(rows: Days, key: Metric, span: 7 | 30) {
  const values = new Map<string, number>()
  let last = ""
  for (const row of rows) {
    const current = value(row, key)
    if (current === undefined) continue
    values.set(row.date, current)
    if (last < row.date) last = row.date
  }
  if (!last) return
  const end = Date.parse(last + "T00:00:00Z")
  const points = Array.from({ length: span }, (_, i) => {
    const date = new Date(end - (span - 1 - i) * 86400000).toISOString().slice(0, 10)
    return { date, value: values.get(date) }
  })
  const observed = points.flatMap((p) => p.value ?? [])
  return {
    points,
    count: observed.length,
    mean: observed.reduce((a, b) => a + b, 0) / observed.length,
    peak: Math.max(...observed),
  }
}

const csvNumber = (n: number | undefined) =>
  n === undefined || !Number.isFinite(n) ? "" : String(Number(n.toFixed(3)))
const isoDate = (s: number) => new Date(s * 1000).toISOString()

export function daysCsv(rows: Days) {
  const header =
    "date_local,steps,distance_m,active_kcal,total_kcal,standing_count,sleep_s,deep_s,light_s,rem_s,awake_s,heart_rate_mean_bpm,resting_mean_bpm,oxygen_mean_percent,stress_mean"
  const lines = rows.map((row) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date)) throw Error("Date non reconnue.")
    const sleep = [0, 1, 2, 3].map((i) => row.sleep?.reduce((sum, r) => sum + r.totals[i], 0))
    const data = [
      row.steps,
      row.metres,
      row.kcal,
      row.total,
      row.standing,
      row.sleepSeconds,
      ...sleep,
      value(row, "hr"),
      value(row, "rest"),
      value(row, "oxygen"),
      value(row, "stress"),
    ]
    return [row.date, ...data.map(csvNumber)].join(",")
  })
  return [header, ...lines.sort(), ""].join("\r\n")
}

// Only whitelisted summary fields. GPS tracks require a separate GPX export.
export function sessionsCsv(rows: History["workouts"]) {
  const header =
    "start_utc,end_utc,sport_id,duration_s,steps,distance_m,kcal,heart_rate_bpm,pulse_min_bpm,pulse_max_bpm,pace_s_per_km,training_load,aerobic,anaerobic,recovery_min,active_score"
  const lines = rows.map((w) => {
    const data = [
      w.sport,
      w.duration,
      w.steps,
      w.metres,
      w.kcal,
      w.bpm || undefined,
      w.pulse?.min,
      w.pulse?.max,
      w.running?.pace ?? w.averagePace,
      w.extra?.load,
      w.extra?.aerobic,
      w.extra?.anaerobic,
      w.extra?.recovery,
      w.extra?.score,
    ]
    return [isoDate(w.start), isoDate(w.end), ...data.map(csvNumber)].join(",")
  })
  return [header, ...lines.sort(), ""].join("\r\n")
}
