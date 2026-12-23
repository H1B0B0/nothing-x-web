import type { Bytes } from "./frames.ts"
const invalid = "Format de séance non reconnu."
export function workouts(family: number, b: Bytes) {
  const modern = family === 0x160
  if (!b.length || (!modern && family !== 0x57)) throw Error(invalid)
  // Two legacy sizes can be batched. An ambiguous multiple is not safe to split.
  const widths = modern ? [b.length] : [32, 54].filter((width) => b.length % width === 0)
  // A second V3 layout has an exact extension count at byte 42. Its total
  // size is always 3 mod 4, distinct from the fixed V3 layouts.
  const counted = modern && b.length >= 43 && b.length === 43 + 4 * b[42]
  if (widths.length !== 1 || (modern && !counted && ![16, 56, 88].includes(b.length)))
    throw Error(invalid)
  const size = widths[0]
  return Array.from({ length: b.length / size }, (_, i) => {
    const v = new DataView(b.buffer, b.byteOffset + i * size, size)
    const int = (offset: number) => v.getUint32(offset, true)
    const short = (offset: number) => v.getUint16(offset, true)
    const start = int(0),
      end = int(modern ? 4 : 26),
      duration = modern ? int(8) : short(4)
    // D395 32-byte summaries do not establish the units or offsets
    // of bytes 7..25. Keep the time window for matching 00E0 and GPS.
    const shortLegacy = !modern && size === 32
    const sport = v.getUint8(modern ? 12 : 6),
      bpm = shortLegacy ? undefined : v.getUint8(modern ? 13 : 7),
      kcal = shortLegacy ? undefined : short(modern ? 14 : 8)
    if (
      start < 1672531200 ||
      end > 4102444800 ||
      !duration ||
      duration > end - start + 1 ||
      end <= start ||
      end - start > 86400 ||
      !sport ||
      (bpm ?? 0) > 250 ||
      (kcal ?? 0) > 30000
    )
      throw Error(invalid)
    const base = counted ? 43 : modern ? 56 : 10
    const onFoot = [1, 2, 3, 4, 25, 26, 27, 38, 39].includes(sport)
    const steps = !shortLegacy && size >= base + 8 && onFoot ? int(base) : undefined
    const metres = !shortLegacy && size >= base + 8 ? int(base + 4) : undefined
    if ((steps ?? 0) > 300000 || (metres ?? 0) > 1500000) throw Error(invalid)
    if (counted && v.getUint8(16) > 2) throw Error(invalid)
    const offset = counted ? 18 : 32
    const extra =
      size === 54 || counted
        ? {
            load: short(offset),
            aerobic: short(offset + 2) / 100,
            anaerobic: short(offset + 4) / 100,
            recovery: short(offset + 6),
            zones: [8, 10, 12, 14, 16].map((k) => short(offset + k)),
            score: counted ? undefined : int(50) / 1000,
          }
        : undefined
    if (
      extra &&
      (extra.aerobic > 5 ||
        extra.anaerobic > 5 ||
        extra.recovery > 10080 ||
        extra.load > 10000 ||
        (extra.score ?? 0) > 10000 ||
        extra.zones.reduce((a, t) => a + t, 0) * 60 > duration + 300)
    )
      throw Error(invalid)
    const run =
      modern && size === 88 && [2, 3, 38].includes(sport)
        ? {
            pace: int(72),
            bestPace: int(68),
            cadence: int(80),
            stride: int(84),
          }
        : undefined
    const running =
      run &&
      run.pace >= 60 &&
      run.pace <= 3600 &&
      run.bestPace >= 60 &&
      run.bestPace <= run.pace &&
      run.cadence > 0 &&
      run.cadence < 300 &&
      run.stride > 0 &&
      run.stride < 400
        ? run
        : undefined
    const pace = onFoot
      ? counted && size >= 55
        ? int(51)
        : size === 54
          ? short(18)
          : undefined
      : undefined
    const averagePace = pace && pace >= 60 && pace <= 3600 ? pace : undefined
    return { start, end, duration, sport, bpm, kcal, metres, steps, extra, running, averagePace }
  })
}

type Point = { time: number; lon: number; lat: number }
export class Tracks {
  private points = new Map<number, Point>()
  add(b: Bytes) {
    if (!b.length || b.length % 12) throw Error(invalid)
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
    for (let i = 0; i < b.length; i += 12) {
      const time = v.getUint32(i, true),
        lon = v.getInt32(i + 4, true) / 1e7,
        lat = v.getInt32(i + 8, true) / 1e7
      if (
        time < 1672531200 ||
        time > 4102444800 ||
        Math.abs(lon) > 180 ||
        Math.abs(lat) > 90 ||
        (!lon && !lat)
      )
        continue
      if (this.points.size >= 50000 && !this.points.has(time)) throw Error("Tracé trop long.")
      this.points.set(time, { time, lon, lat })
    }
  }
  // Match only points within a unique workout window, irrespective of packet order.
  match(sessions: ReturnType<typeof workouts>, samples: ReadonlyMap<number, number>) {
    const beats = [...samples.entries()].sort(([t], [u]) => t - u)
    let j = 0
    const fixes = [...this.points.values()].sort((a, b) => a.time - b.time)
    let i = 0,
      after = 0
    return sessions
      .slice()
      .sort((a, b) => a.start - b.start)
      .map((w, n, all) => {
        const points: Point[] = []
        const next = all[n + 1]?.start ?? Infinity
        while (i < fixes.length && fixes[i].time <= w.end && fixes[i].time < next) {
          const p = fixes[i++]
          if (p.time >= w.start && p.time > after) points.push(p)
        }
        let min = Infinity,
          max = 0,
          count = 0
        while (j < beats.length && beats[j][0] <= w.end && beats[j][0] < next) {
          const [time, bpm] = beats[j++]
          if (time >= w.start && time > after) {
            min = Math.min(min, bpm)
            max = Math.max(max, bpm)
            count++
          }
        }
        after = Math.max(after, w.end)
        return { ...w, points, pulse: count ? { min, max, count } : undefined }
      })
      .reverse()
  }
}
export function gpx(points: Point[]) {
  if (points.length < 2) throw Error(invalid)
  const rows = points.map(({ lat, lon, time }, i) => {
    const segment = i && time - points[i - 1].time > 60 ? "</trkseg><trkseg>" : ""
    return (
      segment +
      '<trkpt lat="' +
      lat.toFixed(7) +
      '" lon="' +
      lon.toFixed(7) +
      '"><time>' +
      new Date(time * 1000).toISOString() +
      "</time></trkpt>"
    )
  })
  return (
    '<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Nothing X Web" xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>' +
    rows.join("") +
    "</trkseg></trk></gpx>"
  )
}
