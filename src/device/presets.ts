import type { Model } from "./models.ts"

// Bit positions in UnknownFunction's lists and Bluetooth mode numbers differ.
const normal = [0, 1, 2, 3, 5, 6, 7]
const listening = [7, 0, 1, 2, 3, 4, 5, 6, 8]
const names = ["Équilibré", "Voix", "Aigus", "Basses", "", "", "Voix +", "Instruments"]
const genres = [
  "Dirac · Opteo",
  "Rock",
  "Électro",
  "Pop",
  "Voix",
  "Classique",
  "",
  "Dirac Opteo",
  "Immersion",
]

// Retain the earlier generation table for the two Ear (web) revisions.
const masks: Partial<Record<Model, number>> = {
  B168: 254,
  B172: 254,
  B179: 254,
  B195: 254,
  B197: 254,
  B175: 252,
  B184: 252,
  B189: 252,
  B185: 253,
  B193: 508,
}
export function equalizer(model: Model) {
  const modes = masks[model]
  const mask = modes ?? (model === "B181" ? 15 : model === "B191" ? 0 : model === "B192" ? 95 : 31)
  const ids = (modes ? listening : normal).filter((_, bit) => mask & (1 << bit))
  const custom = modes ? 6 : 5
  const order = modes ? [0, 7, 8, 3, 1, 5, 2, 4] : [0, 3, 2, 1, 6, 7]
  const presetIds = order.filter((n) => ids.includes(n))
  const presets: string[] = []
  for (const id of presetIds) presets[id] = (modes ? genres : names)[id]
  if (model === "B192") presets[7] = "Détails"
  return {
    presets,
    presetIds,
    customMode: ids.includes(custom) ? custom : undefined,
    eqRead: modes ? 0xc050 : 0xc01f,
    eqWrite: modes ? 0xf01d : 0xf010,
  }
}
