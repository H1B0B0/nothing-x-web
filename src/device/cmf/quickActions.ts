import type { Bytes } from "./frames.ts"

import { sportNames } from "./sports.ts"

// Nothing X 3.10.7 maps calls and music to dedicated ranges internally.
// The A092 record stores the action relative to the context, in little endian.
export const crownSlots = [
  {
    name: "Au repos",
    actions: [
      "Aucune",
      "Enregistrement IA",
      "ChatGPT",
      "Assistant vocal",
      "Météo",
      "Démarrer un sport",
      "Chronomètre · 6",
      "Fréquence cardiaque",
      "Stress",
      "Oxygène sanguin",
      "Calculatrice",
      "Télécommande photo",
      "Actualités",
      "Chronomètre",
      "Coach IA",
      "Musique",
    ],
  },
  { name: "En appel", actions: ["Aucune", "Décrocher ou raccrocher", "Refuser l’appel"] },
  {
    name: "Pendant la lecture",
    actions: [
      "Aucune",
      "Lecture ou pause",
      "Piste précédente",
      "Piste suivante",
      "Monter le volume",
      "Baisser le volume",
    ],
  },
]

export const buttons = { crown: 18, rotate: 49, shake: 52 } as const
export type Assignment = keyof typeof buttons
// QuickGesturesButtonIDType at 0x472a77 in the pinned ARMv7 image.
export type Gesture = (typeof buttons)[Assignment]

// The action enum at 0x472989 uses multiples of 100 per context.
// A092 uses the local code. Context zero has no entry for code 17.
const quickSlots = [
  { name: crownSlots[0].name, actions: [...crownSlots[0].actions, "Messages", undefined, "Exercices"] },
  { name: crownSlots[1].name, actions: [...crownSlots[1].actions, "Ignorer l’appel"] },
  crownSlots[2],
  { name: "Pendant un exercice", actions: ["Aucune", "Pause ou reprise"] },
  { name: "Télécommande photo", actions: ["Aucune", "Prendre une photo"] },
]
const invalid = "Affectations de gestes non reconnues."
export function quickActions(data: Bytes, gesture: Gesture) {
  const contexts = gesture === 18 ? crownSlots : quickSlots
  if (
    !Object.values(buttons).includes(gesture) ||
    data.length !== 1 + 8 * contexts.length ||
    data[0] !== 1
  )
    throw Error(invalid)
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  return contexts.map(({ name, actions }, slot) => {
    const offset = 1 + slot * 8
    const code = view.getUint16(offset + 2, true)
    const value = view.getUint32(offset + 4, true)
    const action = actions[code]
    if (
      data[offset] !== gesture ||
      data[offset + 1] !== slot ||
      !action ||
      (value && (slot !== 0 || code !== 5))
    )
      throw Error(invalid)
    const sport = value ? (sportNames[value] ?? "Sport " + value) : undefined
    return { name, action, sport, code, actions }
  })
}

// Keep service-specific and sport shortcuts visible and preserve their payloads.
// Assign only recognized controls that do not require a separate service.
export function assignable(slot: number, code: number) {
  return Number.isInteger(code) && (slot !== 0 || [0, 4, 7, 8, 9, 10, 13, 15, 16, 18].includes(code))
}
export function changeActions(data: Bytes, gesture: Gesture, codes: number[]) {
  const old = quickActions(data, gesture)
  if (codes.length !== old.length) throw Error(invalid)
  const out = data.slice()
  const view = new DataView(out.buffer, out.byteOffset, out.byteLength)
  for (const [i, entry] of old.entries()) {
    if (entry.code === codes[i]) continue
    if (!assignable(i, codes[i]) || !entry.actions[codes[i]]) throw Error(invalid)
    view.setUint16(3 + i * 8, codes[i], true)
    view.setUint32(5 + i * 8, 0, true)
  }
  quickActions(out, gesture)
  return out
}
