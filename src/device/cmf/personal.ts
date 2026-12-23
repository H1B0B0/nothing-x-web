import type { Bytes } from "./frames.ts"

const invalid = "Format non reconnu. Aucune modification envoyée."
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })
const encoder = new TextEncoder()
function validate(text: string, max: number) {
  const out = encoder.encode(text)
  if (!text.trim() || out.length > max || decoder.decode(out) !== text || /[\p{Cc}\p{Cf}]/u.test(text))
    throw Error("Texte invalide ou trop long · " + max + " octets maximum.")
  return out
}
function readPadded(b: Bytes) {
  const end = b.indexOf(0)
  if (end >= 0 && b.subarray(end).some(Boolean)) throw Error(invalid)
  const text = decoder.decode(end < 0 ? b : b.subarray(0, end))
  validate(text, b.length)
  return text
}
function phone(number: string) {
  if (!/^\+?[0-9][0-9 ()-]{1,23}[0-9]$/.test(number))
    throw Error("Numéro non reconnu. Utilisez des chiffres et un éventuel préfixe +.")
  return validate(number, 25)
}
export function contacts(b: Bytes) {
  if (b.length % 57 || b.length > 57 * 20) throw Error(invalid)
  const seen = new Set<string>()
  return Array.from({ length: b.length / 57 }, (_, index) => {
    const start = index * 57
    const name = readPadded(b.subarray(start, start + 32))
    const number = readPadded(b.subarray(start + 32, start + 57))
    phone(number)
    const key = number.replace(/[^0-9]/g, "")
    if (seen.has(key)) throw Error("Numéro en double.")
    seen.add(key)
    return { name, number }
  })
}
export type Contact = { name: string; number: string }
export function editContact(b: Bytes, index: number, entry: Contact | null) {
  const list = contacts(b)
  if (!Number.isInteger(index) || index < 0 || index > list.length || index >= 20) throw Error(invalid)
  const start = index * 57
  if (!entry) {
    if (!list[index] || list.length === 1) throw Error("Impossible de supprimer le dernier contact.")
    return Uint8Array.of(...b.slice(0, start), ...b.slice(start + 57))
  }
  const out = new Uint8Array(Math.max(b.length, start + 57))
  out.set(b)
  out.fill(0, start, start + 57)
  out.set(validate(entry.name.trim(), 32), start)
  out.set(phone(entry.number.trim()), start + 32)
  contacts(out)
  return out
}

export function quickReplies(b: Bytes) {
  const [count, total] = b
  if (!count || count !== total || count > 10) throw Error(invalid)
  const ids = new Set<number>()
  const rows = []
  let pos = 2
  for (let i = 0; i < count; i++) {
    const id = b[pos],
      size = b[pos + 1] + 256 * b[pos + 2]
    if (!size || pos + 3 + size > b.length || ids.has(id)) throw Error(invalid)
    ids.add(id)
    const msg = decoder.decode(b.slice(pos + 3, pos + 3 + size))
    validate(msg, 128)
    rows.push({ id, msg, start: pos, end: pos + 3 + size })
    pos += 3 + size
  }
  if (pos !== b.length) throw Error(invalid)
  return rows
}
export function editReply(b: Bytes, index: number, value: string) {
  const row = quickReplies(b)[index]
  if (!row) throw Error(invalid)
  const message = validate(value.trim(), 120)
  return Uint8Array.of(...b.slice(0, row.start + 1), message.length, 0, ...message, ...b.slice(row.end))
}

export function kilograms(value: number, unit: "kg" | "lb") {
  if (
    !Number.isInteger(value) ||
    (unit === "lb" ? value < 67 || value > 551 : value < 30 || value > 250)
  )
    throw Error("Poids hors limites.")
  return unit === "kg" ? value : Math.round(value * 0.45359237)
}

export function profile(height: number, weight: number, age: number, sex: number) {
  const fields = [
    [height, 100, 240],
    [weight, 30, 250],
    [age, 18, 100],
    [sex, 0, 1],
  ]
  if (fields.some(([value, min, max]) => !Number.isInteger(value) || value < min || value > max))
    throw Error("Profil hors limites.")
  return Uint8Array.of(height, weight, age, sex)
}
export function message(title: string, text: string, now: number) {
  const heading = validate(title.trim(), 20)
  const body = validate(text.trim(), 128)
  const out = Uint8Array.of(255, 0, 0, 0, 0, 0, heading.length, ...heading, ...body)
  new DataView(out.buffer).setUint32(2, Math.floor(now / 1000))
  return out
}

const cards: [number, string][] = [
  [0, "Vide"],
  [6, "Pas"],
  [12, "Calories"],
  [18, "Station debout"],
  [24, "Activité"],
  [30, "Pouls"],
  [36, "SpO₂"],
  [42, "Stress"],
  [48, "Sommeil"],
  [53, "Météo"],
  [58, "Minuteur"],
  [62, "Respiration"],
  [67, "Chronomètre"],
  [71, "Batterie"],
  [76, "Récents"],
  [81, "Contacts"],
  [86, "Téléphone"],
  [91, "Sport"],
  [92, "Musique"],
  [93, "Objectifs"],
  [94, "Score d’activité"],
  [96, "Cycle"],
  [98, "Météo"],
]
// Only replace tiles with another option of the same size. Existing sports
// carry a separate parameter and remain untouched.
const wide = new Set([1, 7, 13, 19, 25, 31, 37, 43, 49, 54, 72, 77, 82, 87, 92, 93, 94, 95, 96, 97, 98])
function cardName(id: number) {
  return cards.find(([limit]) => id <= limit)?.[1]
}
export function alternatives(id: number) {
  if (!id || !cardName(id) || id === 64 || cardName(id) === "Sport") return []
  const options = []
  for (let i = 1; i <= 98; i++) {
    const name = cardName(i)
    if (!name || name === "Sport" || i === 64 || wide.has(i) !== wide.has(id)) continue
    options.push({ id: i, name: name + " · " + i })
  }
  return options
}
// An unknown group blocks editing the entire list. Preserve full-screen IDs.
export function widgets(b: Bytes) {
  if (b[0] !== 1 || b[1] > 1 || !b[2] || b[2] > 12) throw Error(invalid)
  let pos = 3
  const screens = Array.from({ length: b[2] }, () => {
    const tag = b[pos++],
      count = b[pos++]
    if (tag === 2) {
      if (pos >= b.length) throw Error(invalid)
      const id = count + 256 * b[pos++]
      if (!id) throw Error(invalid)
      return [{ id, sport: 0, full: true, name: "Plein écran nº " + id }]
    }
    if (tag !== 1 || !count || count > 4) throw Error(invalid)
    let slots = 0
    return Array.from({ length: count }, () => {
      const id = b[pos++],
        sport = b[pos++]
      const name = cardName(id)
      slots += wide.has(id) ? 2 : 1
      if (
        slots > 4 ||
        !name ||
        id === 64 ||
        sport === undefined ||
        Boolean(sport) !== (name === "Sport")
      )
        throw Error(invalid)
      return { id, sport, name }
    })
  })
  if (pos !== b.length) throw Error(invalid)
  return screens
}
