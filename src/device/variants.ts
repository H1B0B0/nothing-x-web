import type { Model } from "./models.ts"

// Fast Pair product IDs from Ear (web) and the Nothing X 3.10.7 product tables. See THIRD_PARTY.md.
// Several hardware revisions share the same control profile and finish.
const colors = {
  white: "Blanc",
  black: "Noir",
  orange: "Orange",
  silver: "Argent",
  grey: "Gris",
  blue: "Bleu",
  yellow: "Jaune",
  pink: "Rose",
  green: "Vert",
  teal: "Turquoise",
}

const products: Record<string, [Model, keyof typeof colors]> = {
  "31D53D": ["B181", "white"],
  "624011": ["B181", "black"],
  "1016DD": ["B157", "white"],
  ACC520: ["B155", "white"],
  DEE8C0: ["B155", "black"],
  FEB1C7: ["B171", "white"],
  A20444: ["B171", "black"],
  "5E3FBC": ["B162", "white"],
  "03464E": ["B162", "black"],
  "8B6380": ["B162", "yellow"],
  FC3AAF: ["B174", "white"],
  "5F8F82": ["B163", "orange"],
  "2EB1CA": ["B163", "white"],
  ADD2C4: ["B163", "black"],
  "4DFC4A": ["B164", "orange"],
  "26C190": ["B164", "white"],
  AE35FD: ["B164", "black"],
  D35E18: ["B168", "orange"],
  ACCE54: ["B168", "white"],
  "150A27": ["B168", "black"],
  F29566: ["B172", "black"],
  CA36A6: ["B172", "white"],
  A7B220: ["B172", "orange"],
  "2B353E": ["B172", "blue"],
  C34F3B: ["B162", "black"],
  "404D6D": ["B162", "white"],
  "839E9A": ["B162", "yellow"],
  "19EF24": ["B179", "black"],
  FF2AB0: ["B179", "green"],
  D9AB5D: ["B179", "orange"],
  "3B1320": ["B197", "black"],
  "359A7D": ["B197", "green"],
  "00FDED": ["B197", "orange"],
  "5C587F": ["B184", "blue"],
  "4AEB6E": ["B184", "white"],
  "70F8E3": ["B185", "black"],
  ED5412: ["B185", "white"],
  "509CAE": ["B185", "orange"],
  "2F45F5": ["B172", "black"],
  E1BE45: ["B172", "white"],
  "1253C0": ["B172", "orange"],
  "0F1A4F": ["B172", "blue"],
  F51D3D: ["B195", "black"],
  A544CE: ["B195", "white"],
  "9EAC04": ["B195", "orange"],
  "1D07D4": ["B195", "blue"],
  "53BFE6": ["B195", "green"],
  "072714": ["B195", "pink"],
  C19ECD: ["B170", "black"],
  "2D6FDA": ["B170", "grey"],
  "7D46E5": ["B173", "black"],
  C1EBFD: ["B173", "white"],
  "056133": ["B173", "black"],
  "77FDD8": ["B173", "white"],
  "563DA5": ["B175", "green"],
  "73C9EB": ["B175", "white"],
  "1EFB39": ["B175", "black"],
  BFD53B: ["B186", "black"],
  DE8953: ["B186", "white"],
  "97EF75": ["B186", "yellow"],
  "98D02B": ["B186", "pink"],
  "6F6C71": ["B186", "black"],
  "810478": ["B186", "white"],
  "79B3A9": ["B186", "yellow"],
  A292C6: ["B186", "pink"],
  CC3444: ["B174", "blue"],
  "7B2328": ["B190", "white"],
  E9C3BE: ["B190", "black"],
  "148887": ["B190", "pink"],
  DB45D3: ["B190", "yellow"],
  "8F28ED": ["B189", "blue"],
  E6673A: ["B189", "orange"],
  DCD2CB: ["B189", "white"],
  DA1280: ["B189", "black"],
  CDFDEC: ["B192", "black"],
  "086485": ["B192", "silver"],
  F5C1ED: ["B191", "white"],
  "3824DB": ["B191", "black"],
  "7EFA9B": ["B193", "blue"],
  "8919B6": ["B193", "white"],
  B9A055: ["B193", "black"],
  "005E66": ["E494", "black"],
  "0C3B55": ["E494", "orange"],
  "373872": ["E494", "teal"],
  "3B23CD": ["E494", "white"],
  "5C7AEB": ["E495", "black"],
  "7D7D95": ["E495", "orange"],
  A2D628: ["E495", "white"],
  AA095A: ["E495", "teal"],
}

// Distinguish revisions even if they share the same controls.
export function hardware(model: Model, sku?: string) {
  if (sku && products[sku]?.[0] === model) {
    if (["C34F3B", "404D6D", "839E9A"].includes(sku)) return "B183"
    if (["2F45F5", "E1BE45", "1253C0", "0F1A4F"].includes(sku)) return "B187"
    // The global and Chinese catalogues assign this yellow finish to different revisions.
    if (sku === "97EF75") return "B186 / B198"
    if (["6F6C71", "810478", "79B3A9", "A292C6"].includes(sku)) return "B198"
    if (["056133", "77FDD8"].includes(sku)) return "B201"
  }
  return model
}

export function variant(sku: string | null) {
  if (!sku || !Object.hasOwn(products, sku)) return null
  const [model, color] = products[sku]
  const image = model === "B173" ? `/ear-3-${color}.webp` : `/variants/${model}-${color}.webp`
  return { sku, model, color: colors[color], image }
}

// A finish can have several Fast Pair IDs and hardware revisions.
export function finishes(models: Model[]) {
  const finishes = new Map<string, { image: string; color: string; key: string }>()
  for (const [sku, [model, key]] of Object.entries(products)) {
    if (!models.includes(model) || finishes.has(key)) continue
    const { image, color } = variant(sku)!
    finishes.set(key, { image, color, key })
  }
  return [...finishes.values()]
}

// Colour numbers are product-specific. Only use a colour if that finish is
// present in the selected model's catalogue. Fast Pair remains authoritative.
export function reportedProduct(model: Model, modelCode?: string, colorId?: number) {
  const match = variant(modelCode ?? null)
  if (match) return match.model === model ? match : null
  if (!colorId || model === "B195" || model === "B197") return null
  const indices: Record<number, string> = {
    1: "black",
    2: "white",
    3: "blue",
    6: "green",
    7: "orange",
    8: "yellow",
    9: "grey",
    16: "pink",
    12: "teal",
  }
  const key = model === "B192" && colorId === 2 ? "silver" : indices[colorId]
  const sku = Object.keys(products).find(
    (id) =>
      products[id][0] === model &&
      products[id][1] === key &&
      (!modelCode || hardware(model, id).split(" / ").includes(modelCode)),
  )
  return variant(sku ?? null)
}
