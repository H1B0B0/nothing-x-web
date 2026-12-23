import type { Task } from "./planner.ts"

export type Appointment = Pick<Task, "at" | "title">
export const maxCalendarSize = 1024 * 1024
const invalid = "Calendrier iCalendar invalide ou trop volumineux."
const encode = new TextEncoder()
const day = 86400000
const eventKey = (event: Appointment) => event.at + " " + event.title.normalize("NFC")

function time(value: string, zone: string | undefined) {
  const m = /^(20\d\d)(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)(Z?)$/.exec(value)
  if (!m || (zone && m[7])) return
  const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6])
  if (stamp(wall).slice(0, 15) !== value.slice(0, 15)) return
  if (m[7]) return wall / 1000
  // Check both sides of any DST transition. Do not silently move a meeting
  // through a gap or choose one of two occurrences of the same wall time.
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  })
  function local(t: number) {
    const p = Object.fromEntries(
      formatter.formatToParts(t).map((part) => [part.type, Number(part.value)]),
    )
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
  }
  const offsets = new Set([wall - day, wall + day].map((t) => local(t) - t))
  const candidates = [...offsets].map((offset) => wall - offset).filter((t) => local(t) === wall)
  if (candidates.length === 1) return candidates[0] / 1000
}
function parseEvent(lines: string[]) {
  if (lines.some((s) => /^(?:RECURRENCE-ID|RRULE|RDATE|EXDATE|EXRULE)[:;]|^STATUS:CANCELLED/i.test(s)))
    return
  const summaries = lines.filter((s) => /^SUMMARY[:;]/i.test(s))
  const starts = lines.filter((s) => /^DTSTART[:;]/i.test(s))
  if (summaries.length !== 1 || starts.length !== 1) return
  const summary = /^SUMMARY(?:;LANGUAGE=[\w-]+)?:(.+)$/i.exec(summaries[0])
  if (!summary) return
  const title = summary[1]
    .replace(/\\([nN,;\\])/g, (_, s: string) => (/^[nN]$/.test(s) ? " " : s))
    .trim()
  if (!title || encode.encode(title).length > 150 || /[\p{Cc}\p{Cf}]/u.test(title)) return
  const [field, ...parameters] = starts[0].split(":")[0].split(";")
  let zone: string | undefined
  for (const param of parameters) {
    if (/^VALUE=DATE-TIME$/i.test(param)) continue
    const id = /^TZID=([A-Za-z0-9_+./-]{1,90})$/i.exec(param)
    if (!id || zone) return
    zone = id[1]
  }
  if (!field || !starts[0].includes(":")) return
  const at = time(starts[0].slice(starts[0].indexOf(":") + 1), zone)
  if (at !== undefined) return { at, title }
}
// Never resolve attachments, URLs, organizer details, alarms or custom timezone definitions.
export function calendarEvents(input: string, now = Date.now()) {
  if (input.length > maxCalendarSize || encode.encode(input).length > maxCalendarSize)
    throw Error(invalid)
  const lines = input
    .replace(/^\uFEFF/, "")
    .replace(/\r?\n[ \t]/g, "")
    .trim()
    .split(/\r?\n/)
  if (
    lines.shift()?.toUpperCase() !== "BEGIN:VCALENDAR" ||
    lines.pop()?.toUpperCase() !== "END:VCALENDAR"
  )
    throw Error(invalid)
  const stack: string[] = []
  let total = 0
  const events = new Map<string, Appointment>()
  let current: string[] = []
  for (const line of lines) {
    const tag = /^(BEGIN|END):([A-Z0-9-]+)$/i.exec(line)
    if (tag) {
      const name = tag[2].toUpperCase()
      if (stack.length > 12 || name === "VCALENDAR") throw Error(invalid)
      if (tag[1].toUpperCase() === "BEGIN") {
        stack.push(name)
      } else {
        if (stack.pop() !== name) throw Error(invalid)
        if (name === "VEVENT" && !stack.length) {
          if (++total > 1000) throw Error(invalid)
          try {
            const event = parseEvent(current)
            if (event && event.at > now / 1000 && event.at < 4102444800)
              events.set(eventKey(event), event)
          } catch (error) {
            if (!(error instanceof RangeError)) throw error
          }
          current = []
        }
      }
    } else if (stack.length === 1 && stack[0] === "VEVENT") current.push(line)
    else if (!stack.length && /^METHOD:CANCEL/i.test(line))
      throw Error("Ce fichier contient des annulations.")
  }
  if (stack.length) throw Error(invalid)
  const upcoming = [...events.values()].sort((a, b) => a.at - b.at).slice(0, 100)
  return { upcoming, skipped: total - upcoming.length }
}
export function newEvents(events: Appointment[], stored: Task[]) {
  const seen = new Set(stored.map(eventKey))
  return events.filter((event) => {
    const key = eventKey(event)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
function stamp(t: number) {
  return new Date(t).toISOString().slice(0, 19).replace(/[-:]/g, "") + "Z"
}
function folded(title: string) {
  let n = 8,
    s = "SUMMARY:"
  for (const char of title.replace(/[\\,;]/g, "\\$&")) {
    const size = encode.encode(char).length
    if (n + size > 75) {
      s += "\r\n "
      n = 1
    }
    n += size
    s += char
  }
  return s
}
export function calendarFile(entries: Task[], now = Date.now()) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Nothing X Web//CMF//FR"]
  for (const entry of entries) {
    if (!entry.enabled || entry.done || entry.repeat || entry.at <= now / 1000) continue
    if (/[\p{Cc}\p{Cf}]/u.test(entry.title)) throw Error(invalid)
    lines.push(
      "BEGIN:VEVENT",
      "UID:cmf-" + entry.at + "-" + entry.id + "@nothing-x.com",
      "DTSTAMP:" + stamp(now),
      "DTSTART:" + stamp(entry.at * 1000),
      folded(entry.title),
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    )
  }
  if (lines.length === 3) return
  return [...lines, "END:VCALENDAR", ""].join("\r\n")
}
