// Nothing X 3.10.7, watch_white_list and the global device catalogue.
// These are watch product codes, not six-character audio Fast Pair IDs.
export const watchModels = [
  {
    id: "D398",
    code: "34F72851",
    name: "CMF Watch Pro 2",
    image: "/variants/D398-orange.webp",
    display: "466 × 466",
    finishes: {
      "01": "black",
      "09": "black",
      "10": "black",
      "11": "grey",
      "12": "grey",
      "13": "orange",
      "14": "orange",
      "15": "blue",
      "16": "blue",
    },
  },
  {
    id: "D395",
    code: "82D5BB72",
    name: "CMF Watch Pro",
    image: "/variants/D395-silver.webp",
    display: "410 × 502",
    finishes: {
      "01": "black",
      "02": "silver",
      "03": "black",
      "04": "silver",
      "05": "orange",
      "06": "orange",
      "07": "ash",
      "08": "ash",
    },
  },
  {
    id: "D399",
    code: "335BBD62",
    name: "CMF Watch 3 Pro",
    image: "/variants/D399-black.webp",
    display: "466 × 466",
    finishes: {},
  },
] as const
export type WatchModel = (typeof watchModels)[number]
export function watchIdentity(value: string) {
  const name = value.toUpperCase().replace(/[^A-Z0-9]/g, "")
  const model = watchModels.find(
    (m) => name === m.id || name === m.code || (name.length === 10 && name.startsWith(m.code)),
  )
  if (model) {
    const colors: Record<string, string> = model.finishes
    const color = name.length === 10 ? colors[name.slice(8)] : undefined
    return { model, color }
  }
  // Match generations before the shorter "Watch Pro" prefix, allowing a BLE suffix.
  if (!/^(?:CMF(?: BY NOTHING)?\s*)?WATCH/i.test(value)) return
  const label = value
    .toUpperCase()
    .replace(/^(?:CMF(?: BY NOTHING)?\s*)?WATCH\s*/, "")
    .trim()
  if (/^(?:PRO\s*2|2\s*PRO)(?:$|[- _()])/.test(label)) return { model: watchModels[0] }
  if (/^(?:3\s*PRO|PRO\s*3)(?:$|[- _()])/.test(label)) return { model: watchModels[2] }
  if (/^PRO(?:$|[-_][\da-fA-F]{4}$| [\da-fA-F]{4}$)/.test(label)) return { model: watchModels[1] }
}
export function identifyWatch(name: string, modelNumber: string) {
  const identity = watchIdentity(modelNumber) ?? watchIdentity(name)
  const model = identity?.model
  const color = identity?.color
  return { model, color, image: model && color ? `/variants/${model.id}-${color}.webp` : model?.image }
}
export function batteryLevel(data?: DataView) {
  if (data?.byteLength !== 1) return
  const value = data.getUint8(0)
  return value <= 100 ? value : undefined
}
