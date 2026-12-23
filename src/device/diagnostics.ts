import { audioOptions } from "./audioOptions.ts"
import { profile, versionAllows, type Model } from "./models.ts"
import { queries, type State } from "./settings.ts"

const labels: Record<number, string> = {
  0xc007: "Batteries",
  0xc042: "Version",
  0xc01e: "Contrôle du bruit",
  0xc01f: "Égaliseur",
  0xc050: "Égaliseur",
  0xc04e: "Boost Bass",
  0xc011: "Veille automatique",
  0xc023: "Intensité Mimi",
  0xc045: "Groupe d’enceintes",
  0xc06b: "Source Auracast",
  0xc041: "Faible latence",
  0xc00e: "Détection de port",
  0xc027: "Double connexion",
  0xc018: "Gestes",
  0xc05e: "Super Mic",
  0xc060: "Talkie-walkie",
  0xc017: "LED",
  0xc01c: "Modèle",
  0xc00c: "Couleur",
  0xc00d: "Fonctions",
  0xc044: "Courbe personnalisée",
  0xc04d: "Bandes principales",
  0xc06d: "Bandes de précision",
}
export function checkList(model: Model, state: State) {
  const options = audioOptions(model, state.firmware)
  const p = profile(model, state.firmware)
  const list = new Set(queries(model, state.firmware))
  if (p.anc) list.add(0xc01e)
  if (p.customMode && p.customMode === state.eq) list.add(0xc044)
  if (state.advanced === 1) list.add(0xc04d)
  if (state.precision === 1) list.add(0xc06d)
  if (!p.dual) list.delete(0xc027)
  return [...list].flatMap((code) => {
    const option = options.find((o) => o.read === code)
    if (option && !versionAllows(model, state.firmware, option.key)) return []
    const label = option?.label ?? labels[code]
    return label ? [{ code, label }] : []
  })
}

// Keep only the outcome. Never retain device bytes, personal names or host lists.
export function observation(code: number, patch: State) {
  if (code === 0xc011) return patch.standby ? "Reçu" : "Format inconnu"
  if (code === 0xc007) return patch.battery && Object.keys(patch.battery).length ? "Reçu" : "Incomplet"
  if (code === 0xc042) return patch.firmware ? "Reçu" : "Incomplet"
  if (code === 0xc01e) return patch.anc ? "Reçu" : "Incomplet"
  if (code === 0xc018) return patch.gestures?.length ? "Reçu" : "Incomplet"
  return Object.keys(patch).length ? "Reçu" : "Format inconnu"
}
export type Outcomes = Map<number, ReturnType<typeof observation>>
