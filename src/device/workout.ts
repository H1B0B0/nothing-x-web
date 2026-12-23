// Geometry stays local. A break in recording must never add a straight line,
// distance or elapsed time between the end and start of two segments.
type Point = { lat: number; lon: number; time?: number; hr?: number; alt?: number }
const radians = Math.PI / 180
function distance(a: Point, b: Point) {
  const dLat = (b.lat - a.lat) * radians
  const dLon = (b.lon - a.lon) * radians
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * radians) * Math.cos(b.lat * radians) * Math.sin(dLon / 2) ** 2
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, h)))
}
export function summarize(segments: Point[][]) {
  const points = segments.flat()
  if (!segments.length || !points.length || points.length > 30000 || segments.length > 500) throw Error()
  let metres = 0,
    duration = 0,
    climb = 0,
    timed = true,
    elevation = true
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  const reference = points[0]
  const scale = Math.cos(reference.lat * radians)
  const pulse: number[] = []
  const paths = segments.map((segment) => {
    if (segment.length < 2) throw Error()
    let lon = reference.lon,
      x = 0
    return segment.map((p, i) => {
      if (
        !Number.isFinite(p.lat) ||
        !Number.isFinite(p.lon) ||
        Math.abs(p.lat) > 90 ||
        Math.abs(p.lon) > 180
      )
        throw Error()
      if (p.hr !== undefined && Number.isInteger(p.hr) && p.hr > 0 && p.hr <= 255) pulse.push(p.hr)
      const prev = segment[i - 1]
      if (prev) {
        metres += distance(prev, p)
        if (
          prev.time === undefined ||
          p.time === undefined ||
          !Number.isFinite(p.time - prev.time) ||
          p.time < prev.time
        )
          timed = false
        else duration += (p.time - prev.time) / 1000
        if (prev.alt === undefined || p.alt === undefined) elevation = false
        else climb += Math.max(0, p.alt - prev.alt)
      }
      x += (((p.lon - lon + 540) % 360) - 180) * scale
      lon = p.lon
      const y = reference.lat - p.lat
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
      return [x, y]
    })
  })
  const zoom = Math.min(280 / (right - left || 1e-10), 140 / (bottom - top || 1e-10))
  const route = paths
    .map((path) =>
      path
        .map(
          ([x, y], i) =>
            (i ? "L" : "M") +
            (150 + zoom * (x - (left + right) / 2)).toFixed(1) +
            " " +
            (80 + zoom * (y - (top + bottom) / 2)).toFixed(1),
        )
        .join(""),
    )
    .join("")
  return {
    route,
    metres,
    seconds: timed && duration > 0 ? duration : undefined,
    climb: elevation ? climb : undefined,
    average: pulse.length ? Math.round(pulse.reduce((n, v) => n + v, 0) / pulse.length) : undefined,
    count: points.length,
  }
}

function decimal(text?: string | null) {
  if (!text?.trim() || !/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text.trim())) return
  const n = Number(text)
  if (Number.isFinite(n)) return n
}

function documentRoot(xml: string, name: string) {
  if (xml.length > 4_194_304 || /<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(xml)) throw Error()
  const doc = new DOMParser().parseFromString(xml, "application/xml")
  if (doc.documentElement.localName !== name || doc.querySelector("parsererror")) throw Error()
  return doc.documentElement
}

const children = (node: Element, name: string) =>
  Array.from(node.children).filter((el) => el.localName === name)

// TCX carries timed readings even for indoor sessions without a GPS track.
export function parseTcx(xml: string) {
  const root = documentRoot(xml, "TrainingCenterDatabase")
  const sessions = children(root, "Activities").flatMap((a) => children(a, "Activity"))
  if (sessions.length !== 1) throw Error()
  const tracks = children(sessions[0], "Lap").flatMap((lap) => children(lap, "Track"))
  const samples = new Map<number, number>()
  const now = Date.now()
  for (const track of tracks) {
    for (const point of children(track, "Trackpoint")) {
      const time = children(point, "Time")[0]?.textContent?.trim()
      const hr = children(point, "HeartRateBpm")[0]
      const value = hr && children(hr, "Value")[0]?.textContent?.trim()
      if (!time || !value || !/^\d{2,3}$/.test(value)) continue
      if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(time)) continue
      const ts = Date.parse(time)
      const bpm = Number(value)
      if (!Number.isFinite(ts) || ts > now || bpm < 30 || bpm > 240) continue
      // Date.parse rolls dates like February 30 into the following month.
      const day = time.slice(0, 10)
      if (new Date(day).toISOString().slice(0, 10) !== day) continue
      samples.set(ts, bpm)
    }
  }
  if (!samples.size || samples.size > 30000) throw Error()
  const end = Math.max(...samples.keys())
  const values = [...samples.values()]
  return {
    kind: "tcx",
    end,
    last: samples.get(end)!,
    count: values.length,
    min: Math.min(...values),
    max: Math.max(...values),
    average: values.reduce((sum, value) => sum + value, 0) / values.length,
  } as const
}

export function parseWorkout(xml: string) {
  const segments = children(documentRoot(xml, "gpx"), "trk").flatMap((t) => children(t, "trkseg"))
  return summarize(
    segments.map((segment) =>
      children(segment, "trkpt").map((p) => {
        const time = children(p, "time")[0]?.textContent?.trim()
        const alt = decimal(children(p, "ele")[0]?.textContent)
        return {
          lat: decimal(p.getAttribute("lat")) ?? NaN,
          lon: decimal(p.getAttribute("lon")) ?? NaN,
          time: time && /(?:Z|[+-]\d\d:\d\d)$/.test(time) ? Date.parse(time) : undefined,
          hr: decimal(children(p, "extensions")[0]?.getElementsByTagNameNS("*", "hr")[0]?.textContent),
          alt: alt !== undefined && Math.abs(alt) <= 12000 ? alt : undefined,
        }
      }),
    ),
  )
}
