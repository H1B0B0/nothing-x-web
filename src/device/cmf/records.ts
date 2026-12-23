import type { Bytes } from "./frames.ts"
import type { WatchModel } from "../watchModels.ts"
const viewOf = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

// The 40-byte alarm format stores the weekday mask separately from flags.
// Reject extended records and preserve flags verbatim.
export function alarmRecord(bytes: Uint8Array) {
  if (bytes.length !== 40 || bytes[5] > 1) return
  const seconds = viewOf(bytes).getUint32(0)
  if (seconds >= 86400) return
  const label = bytes.subarray(8)
  const end = label.indexOf(0)
  try {
    const name = new TextDecoder("utf-8", { fatal: true }).decode(
      end < 0 ? label : label.subarray(0, end),
    )
    if (/[\p{Cc}\p{Cf}]/u.test(name)) return
    return { seconds, index: bytes[4], enabled: bytes[5] === 1, repeat: bytes[6], flags: bytes[7], name }
  } catch {
    return
  }
}

const invalid = "Format de la montre non reconnu. Aucune modification."
function range(n: number, min: number, max: number) {
  if (!Number.isInteger(n) || n < min || n > max)
    throw Error("Valeur attendue entre " + min + " et " + max + ".")
  return n
}
export function alarms(bytes: Bytes) {
  if (bytes.length % 40 || bytes.length > 200) throw Error(invalid)
  const indices = new Set<number>()
  return Array.from({ length: bytes.length / 40 }, (_, i) => {
    const rec = alarmRecord(bytes.subarray(40 * i, 40 * i + 40))
    if (!rec || indices.has(rec.index) || rec.seconds % 60) throw Error(invalid)
    indices.add(rec.index)
    return rec
  })
}
// CMF Watch Pro / Pro 2. WatchCommands.Days and Gadgetbridge Alarm agree:
// bit 0 is Monday, bit 6 Sunday, and an empty mask means once.
export function alarmOptions(bytes: Bytes, model?: WatchModel["id"]) {
  const rows = alarms(bytes).map((a, i) => {
    const slot = bytes.subarray(i * 40 + 8, i * 40 + 40)
    const end = slot.indexOf(0)
    return {
      ...a,
      canRename: end < 0 || !slot.subarray(end).some(Boolean),
      canRepeat: (model === "D395" || model === "D398") && a.repeat < 128,
    }
  })
  // Both writers send the complete list with consecutive zero-based indexes.
  // Never clone or move a row with an unrecognised layout or hidden data.
  const compact = rows.every(
    (a, i) => a.index === i && a.canRepeat && a.canRename && (a.flags === 0 || a.flags === 0xff),
  )
  return {
    rows,
    canDuplicate: compact && rows.length > 0 && rows.length < 5,
    canRemove: compact && rows.length > 1,
  }
}
export function changeAlarm(
  bytes: Bytes,
  index: number,
  hhmm: string,
  enabled: boolean,
  label?: string,
  edit?: { model: WatchModel["id"]; operation?: string; repeat?: string },
) {
  const { rows, canDuplicate, canRemove } = alarmOptions(bytes, edit?.model)
  const current = rows[index]
  if (!current) throw Error(invalid)
  if (edit?.operation === "remove") {
    if (!canRemove) throw Error(invalid)
    const out = new Uint8Array(bytes.length - 40)
    out.set(bytes.subarray(0, index * 40))
    out.set(bytes.subarray((index + 1) * 40), index * 40)
    for (let i = index; i < rows.length - 1; i++) out[i * 40 + 4] = i
    return out
  }
  const duplicate = edit?.operation === "duplicate"
  if (edit?.operation !== undefined && !(duplicate && canDuplicate)) throw Error(invalid)
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm)) throw Error(invalid)
  const [h, m] = hhmm.split(":").map(Number)
  const seconds = h * 3600 + m * 60
  const offset = duplicate ? bytes.length : index * 40
  const out = new Uint8Array(bytes.length + (duplicate ? 40 : 0))
  out.set(bytes)
  if (duplicate) {
    if (rows.some((a) => a.seconds === seconds)) throw Error("Choisissez une autre heure pour la copie.")
    out.set(bytes.subarray(index * 40, index * 40 + 40), offset)
    out[offset + 4] = rows.length
  }
  viewOf(out).setUint32(offset, seconds)
  out[offset + 5] = Number(enabled)
  if (edit?.repeat !== undefined) {
    if (!current.canRepeat || !/^(0|[1-9]\d{0,2})$/.test(edit.repeat)) throw Error(invalid)
    out[offset + 6] = range(Number(edit.repeat), 0, 127)
  }
  if (label !== undefined && label !== current.name) {
    const encoded = new TextEncoder().encode(label)
    const slot = out.subarray(offset + 8, offset + 40)
    if (
      encoded.length > 32 ||
      /[\p{Cc}\p{Cf}]/u.test(label) ||
      new TextDecoder().decode(encoded) !== label
    )
      throw Error("Nom invalide ou trop long · 32 octets maximum.")
    if (!current.canRename) throw Error(invalid)
    slot.fill(0)
    slot.set(encoded)
  }
  return out
}
export function reminder(bytes: Bytes) {
  if (bytes.length !== 11 || bytes[0] > 1) throw Error(invalid)
  const v = viewOf(bytes)
  // Older watches and D398 reports differ. Accept only an unambiguous layout.
  const layouts = [true, false].filter(
    (le) =>
      v.getUint16(1, le) > 0 &&
      v.getUint16(1, le) <= 180 &&
      v.getUint32(3, le) < 86400 &&
      v.getUint32(7, le) < 86400,
  )
  if (layouts.length !== 1) throw Error(invalid)
  return { enabled: !!bytes[0], minutes: v.getUint16(1, layouts[0]), le: layouts[0] }
}
// D399 V2 reports two independent time windows. Some firmware
// includes a success byte. Do not feed these records into the V1 editor.
export function reminderV2(data: Bytes) {
  const b = data.length === 21 && data[0] === 1 ? data.subarray(1) : data
  if (b.length !== 20 || b[0] > 1 || b[1] > 1) throw Error(invalid)
  const view = viewOf(b)
  const minutes = view.getUint16(2, true)
  if (minutes > 1440 || (b[0] && !minutes)) throw Error(invalid)
  function time(at: number) {
    const seconds = view.getUint32(at, true)
    if (seconds >= 86400 || seconds % 60 !== 0) throw Error(invalid)
    return new Date(seconds * 1000).toISOString().slice(11, 16)
  }
  return {
    enabled: b[0] === 1,
    minutes,
    quiet: b[1] === 1,
    quietStart: time(4),
    quietEnd: time(8),
    start: time(12),
    end: time(16),
  }
}

export function quietHours(bytes: Bytes) {
  const { le } = reminder(bytes)
  const seconds = [3, 7].map((offset) => viewOf(bytes).getUint32(offset, le))
  if (seconds.some((s) => s % 60)) return
  return seconds.map((s) => new Date(s * 1000).toISOString().slice(11, 16))
}
export function changeReminder(
  bytes: Bytes,
  minutes: number,
  enabled: boolean,
  quiet?: [string, string],
) {
  const out = bytes.slice()
  viewOf(out).setUint16(1, range(minutes, 1, 180), reminder(bytes).le)
  out[0] = Number(enabled)
  if (quiet) {
    if (!quietHours(bytes)) throw Error(invalid)
    for (const [i, t] of quiet.entries()) {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) throw Error(invalid)
      const [h, m] = t.split(":").map(Number)
      viewOf(out).setUint32(3 + 4 * i, h * 3600 + m * 60, reminder(bytes).le)
    }
  }
  return out
}
export function goals(steps: number, metres: number, kcal: number) {
  const out = new Uint8Array(10)
  const view = viewOf(out)
  view.setUint32(0, range(steps, 2000, 30000))
  view.setUint32(4, range(metres, 1000, 65000))
  view.setUint16(8, range(kcal, 100, 5000))
  return out
}
export function testNotification(now: number) {
  const title = new TextEncoder().encode("Nothing X Web")
  const text = new TextEncoder().encode("Test Bluetooth")
  const out = Uint8Array.of(255, 0, 0, 0, 0, 0, title.length, ...title, ...text)
  viewOf(out).setUint32(2, Math.floor(now / 1000))
  return out
}
// A local validation failure must not tear down the authenticated session.
export class ClockCheckError extends Error {}

// The observation is never the target. Only the current device time goes on the wire.
export function clock(
  observed: string,
  started: Date,
  confirmed: boolean,
  now: Date,
  model?: WatchModel["id"],
) {
  const seen = new Date(observed)
  const gap = Math.floor(started.getTime() / 1000) * 1000 - seen.getTime()
  if (
    !Number.isFinite(+seen) ||
    !Number.isFinite(+started) ||
    !Number.isFinite(+now) ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?$/.test(observed) ||
    new Date(+seen - seen.getTimezoneOffset() * 60000).toISOString().slice(0, observed.length) !==
      observed
  )
    throw new ClockCheckError("Date ou heure non valide.")
  if (!confirmed || now < started || +now - +started > 90000)
    throw new ClockCheckError("Contrôle expiré ou non confirmé. Recommencez la comparaison.")
  if (
    seen.toDateString() !== now.toDateString() ||
    started.toDateString() !== now.toDateString() ||
    started.getTimezoneOffset() !== now.getTimezoneOffset() ||
    seen.getTimezoneOffset() !== now.getTimezoneOffset() ||
    now.getFullYear() < 2024 ||
    now.getFullYear() > 2037
  )
    throw new ClockCheckError("Heure refusée. Vérifiez la date et le fuseau horaire.")
  if (gap < 0) throw new ClockCheckError("La montre est en avance. Ne synchronisez pas son heure.")
  // A matching display can still hide a backwards step due to rounding and
  // Bluetooth latency. Keep a margin and never infer seconds on Android.
  if (model === "D398" && observed.length !== 19)
    throw new ClockCheckError("La comparaison nécessite les secondes de la montre.")
  if (model === "D398" && gap < 5000)
    throw new ClockCheckError(
      "Moins de 5 secondes d’écart. Gardez l’heure actuelle et essayez la lecture des mesures.",
    )
  if (gap > 300000 || (model !== "D398" && gap < 60000))
    throw new ClockCheckError(
      model === "D398"
        ? "Le décalage dépasse cinq minutes. Vérifiez l’heure de la montre."
        : "Heure refusée. Vérifiez que la montre retarde de 1 à 5 minutes.",
    )
  const out = new Uint8Array(8)
  viewOf(out).setInt32(0, Math.floor(+now / 1000))
  viewOf(out).setInt32(4, -now.getTimezoneOffset() * 60000)
  return out
}

export function sports(bytes: Bytes) {
  if (bytes.length < 2 || bytes.length > 37 || bytes[0] !== bytes.length - 1) throw Error(invalid)
  const ids = [...bytes.slice(1)]
  const end = ids.indexOf(0)
  if (end !== -1 && ids.slice(end).some(Boolean)) throw Error(invalid)
  const list = ids.filter(Boolean)
  if (!list.length || new Set(list).size !== list.length) throw Error(invalid)
  return list
}
export function promote(bytes: Bytes, index: number) {
  const list = sports(bytes)
  range(index, 0, list.length - 1)
  list.unshift(...list.splice(index, 1))
  const out = bytes.slice()
  out.set(list, 1)
  return out
}
export function installed(bytes: Bytes) {
  const [result, index, total, capacity] = bytes
  if (
    result !== 1 ||
    !total ||
    index >= total ||
    total > capacity ||
    capacity > 64 ||
    (bytes.length !== 4 + total * 4 &&
      (bytes.length !== 8 + total * 4 || viewOf(bytes).getUint32(bytes.length - 4) !== 0xffffffff))
  )
    throw Error(invalid)
  const ids = Array.from({ length: total }, (_, i) => viewOf(bytes).getUint32(4 + i * 4, true))
  if (ids.includes(0) || new Set(ids).size !== total) throw Error(invalid)
  return { index, capacity, ids }
}
