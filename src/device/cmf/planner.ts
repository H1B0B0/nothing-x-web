import { quickActions, changeActions, buttons, type Assignment } from "./quickActions.ts"
import { newEvents, type Appointment } from "./calendar.ts"
import type { Bytes } from "./frames.ts"
import { cities } from "./cities.ts"
import { widgets, alternatives } from "./personal.ts"

export const commands = {
  quick: 0x90c5,
  crown: 0x9092,
  rotate: 0x9092,
  shake: 0x9092,
  quiet: 0x90a2,
  clocks: 0x906f,
  tasks: 0x9072,
  cycle: 0x9071,
  sleep: 0x9074,
  screens: 0x906d,
} as const
export type Section = keyof typeof commands
export type Task = {
  id: number
  enabled: boolean
  at: number
  done: boolean
  days: number
  repeat: number
  title: string
}
export type Edit =
  | { kind: Assignment; actions: number[] }
  | { kind: "clocks"; add: number }
  | { kind: "clocks"; remove: number }
  | { kind: "tasks"; task: Task }
  | { kind: "tasks"; events: Appointment[] }
  | { kind: "tasks"; remove: number }
  | { kind: "cycle"; enabled: boolean; notify: boolean; period: number; length: number }
  | { kind: "sleep"; minutes: number }
  | { kind: "quick"; enabled: boolean }
  | { kind: "quiet"; mode: "off" | "always" | "scheduled"; start: string; end: string }
  | { kind: "screens"; row: number; tile: number; replace: number }
  | { kind: "screens"; first: number }
  | { kind: "screens"; loop: boolean }
const invalid = "Format ou valeur non reconnu. Aucune modification envoyée."
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })
const view = (b: Bytes) => new DataView(b.buffer, b.byteOffset, b.byteLength)
const of = Uint8Array.of.bind(Uint8Array)
function between(n: number, min: number, max: number) {
  if (!Number.isInteger(n) || n < min || n > max) throw Error(invalid)
  return n
}
export function localTime(id: number, at: Date) {
  try {
    return new Intl.DateTimeFormat("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: cities[id][1],
    }).format(at)
  } catch {
    return "—"
  }
}
export function clocks(b: Bytes) {
  const n = between(b[1], 0, 20)
  if (b[0] !== 1 || b.length !== 2 + 2 * n) throw Error(invalid)
  // Two public references differ. A city ID always fits in one byte.
  const little = b[2] !== 0
  const ids = Array.from({ length: n }, (_, i) => between(view(b).getUint16(2 + i * 2, little), 1, 125))
  if (new Set(ids).size !== n) throw Error(invalid)
  return { ids, little }
}
function taskBytes(t: Task) {
  const title = new TextEncoder().encode(t.title)
  between(title.length, 1, 150)
  if (!t.title.trim() || decoder.decode(title) !== t.title || /[\p{Cc}\p{Cf}]/u.test(t.title))
    throw Error("Titre non valide.")
  const out = of(
    between(t.id, 1, 255),
    +t.enabled,
    0,
    0,
    0,
    0,
    +t.done,
    between(t.days, 0, 127),
    between(t.repeat, 0, 5),
    title.length,
    ...title,
  )
  if ((t.repeat === 5) !== !!t.days) throw Error(invalid)
  view(out).setUint32(2, between(t.at, 946684801, 4102444799))
  return out
}
export function tasks(b: Bytes) {
  if (b[0] !== 1 || b.length > 4096) throw Error(invalid)
  between(b[1], 0, 40)
  const ids = new Set<number>()
  let p = 2
  const result = Array.from({ length: b[1] }, () => {
    if (p + 10 > b.length || b[p + 1] > 1 || b[p + 6] > 1 || ids.has(b[p])) throw Error(invalid)
    const end = p + 10 + b[p + 9]
    if (end > b.length) throw Error(invalid)
    const t = {
      id: b[p],
      enabled: !!b[p + 1],
      at: view(b).getUint32(p + 2),
      done: !!b[p + 6],
      days: b[p + 7],
      repeat: b[p + 8],
      title: decoder.decode(b.subarray(p + 10, end)),
    }
    const encoded = taskBytes(t)
    if (encoded.length !== end - p || encoded.some((v, i) => v !== b[p + i])) throw Error(invalid)
    p = end
    ids.add(t.id)
    return t
  })
  if (p !== b.length) throw Error(invalid)
  return result
}
export function cycle(b: Bytes) {
  if (
    b.length !== 23 ||
    b[0] !== 1 ||
    [1, 2, 3, 5, 7].some((i) => b[i] > 1) ||
    [4, 6, 8].some((i) => b[i] > 14)
  )
    throw Error(invalid)
  const v = view(b)
  const start = between(v.getUint32(11), 946684801, 4102444799)
  const first = v.getUint32(15),
    last = v.getUint32(19)
  if ((first || last) && (first <= 946684800 || last < first || last >= 4102444800)) throw Error(invalid)
  return {
    enabled: !!b[1],
    notify: !!b[2],
    period: between(b[9], 2, 15),
    length: between(b[10], 15, 90),
    start,
  }
}
export function sleepTarget(b: Bytes) {
  if (b.length !== 3 || b[0] !== 1) throw Error(invalid)
  return between(view(b).getUint16(1, true), 240, 1440)
}
export function quick(b: Bytes) {
  if (b.length !== 2 || b[0] !== 1 || b[1] > 1) throw Error(invalid)
  return b[1] === 1
}
export function quiet(b: Bytes) {
  if (b.length !== 19 || b[0] !== 1 || b[1] + b[2] > 1) throw Error(invalid)
  const read = (offset: number, max: number) =>
    String(between(view(b).getUint32(offset, true), 0, max)).padStart(2, "0")
  const start = read(3, 23) + ":" + read(7, 59)
  const end = read(11, 23) + ":" + read(15, 59)
  if (b[2] && start === end) throw Error("La fin et le début doivent être différents.")
  return { start, end, mode: b[1] ? "always" : b[2] ? "scheduled" : "off" }
}
export function validateSection(section: Section, b: Bytes) {
  if (section === "crown" || section === "rotate" || section === "shake") {
    quickActions(b, buttons[section])
    return
  }
  const readers = { quick, quiet, clocks, tasks, cycle, sleep: sleepTarget, screens: widgets }
  readers[section](b)
}
export function changed(previous: Bytes, edit: Edit) {
  validateSection(edit.kind, previous)
  let out = previous.slice()
  switch (edit.kind) {
    case "rotate":
    case "shake":
    case "crown":
      return changeActions(previous, buttons[edit.kind], edit.actions)
    case "quick":
      out[1] = +edit.enabled
      break
    case "quiet": {
      if (!["off", "always", "scheduled"].includes(edit.mode)) throw Error(invalid)
      out[1] = Number(edit.mode === "always")
      out[2] = Number(edit.mode === "scheduled")
      if (out[2]) {
        for (const [i, t] of [edit.start, edit.end].entries()) {
          if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) throw Error(invalid)
          const [hour, minute] = t.split(":").map(Number)
          view(out).setUint32(3 + i * 8, hour, true)
          view(out).setUint32(7 + i * 8, minute, true)
        }
      }
      break
    }
    case "sleep":
      view(out).setUint16(1, between(edit.minutes, 240, 1440), true)
      break
    case "cycle":
      out[1] = +edit.enabled
      out[2] = +edit.notify
      out[9] = between(edit.period, 2, 15)
      out[10] = between(edit.length, 15, 90)
      break
    case "clocks": {
      const { ids, little } = clocks(previous)
      if (!ids.length)
        throw Error("Ajoutez une première ville avec Nothing X pour identifier le format de la montre.")
      if ("add" in edit) ids.push(between(edit.add, 1, 125))
      else {
        const index = ids.indexOf(edit.remove)
        if (index < 0 || ids.length === 1) throw Error(invalid)
        ids.splice(index, 1)
      }
      out = new Uint8Array(2 + ids.length * 2)
      out.set([1, ids.length])
      ids.forEach((id, i) => view(out).setUint16(2 + 2 * i, id, little))
      break
    }
    case "tasks": {
      const list = tasks(previous)
      if ("events" in edit) {
        const entries = newEvents(edit.events, list)
        if (
          !entries.length ||
          entries.length !== edit.events.length ||
          entries.length + list.length > 40
        )
          throw Error("Rappel en double ou capacité dépassée.")
        for (const entry of entries) {
          if (entry.at <= Date.now() / 1000) throw Error("Un rendez-vous est déjà passé.")
          let id = 1
          while (list.some((t) => t.id === id)) id++
          list.push({
            id,
            title: entry.title,
            at: entry.at,
            days: 0,
            repeat: 0,
            enabled: true,
            done: false,
          })
        }
      } else if ("remove" in edit) {
        const index = list.findIndex((t) => t.id === edit.remove)
        if (index === -1) throw Error(invalid)
        list.splice(index, 1)
      } else {
        const entry = { ...edit.task }
        if (entry.id === 0) {
          entry.id = 1
          while (list.some((t) => t.id === entry.id)) entry.id++
          list.push(entry)
        } else {
          const index = list.findIndex((t) => t.id === entry.id)
          if (index < 0) throw Error(invalid)
          list[index] = entry
        }
      }
      out = of(1, list.length, ...list.flatMap((t) => [...taskBytes(t)]))
      break
    }
    case "screens": {
      // Preserve whole validated groups, including the original IDs and sport params.
      const screens = widgets(previous)
      if (screens.length > 7) throw Error(invalid)
      if ("loop" in edit) out[1] = +edit.loop
      else {
        let p = 3
        const groups = screens.map((row) => {
          const length = previous[p] === 2 ? 3 : 2 + 2 * row.length
          const group = previous.slice(p, p + length)
          p += length
          return group
        })
        if ("first" in edit)
          groups.unshift(...groups.splice(between(edit.first, 0, groups.length - 1), 1))
        else {
          const group = groups[between(edit.row, 0, groups.length - 1)]
          if (group[0] !== 1) throw Error(invalid)
          const offset = 2 + 2 * between(edit.tile, 0, group[1] - 1)
          if (!alternatives(group[offset]).some((t) => t.id === edit.replace)) throw Error(invalid)
          group[offset] = edit.replace
        }
        out = of(...previous.slice(0, 3), ...groups.flatMap((g) => [...g]))
      }
    }
  }
  validateSection(edit.kind, out)
  return out
}
