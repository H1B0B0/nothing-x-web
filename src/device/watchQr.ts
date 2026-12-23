import { identifyWatch, type WatchModel } from "./watchModels.ts"

type WatchHint = { model: WatchModel; color?: string; image: string }

// The QR is untrusted product metadata. Never open its URL or use it to identify a BLE grant.
export function watchFromQr(raw: string): WatchHint | undefined {
  if (
    typeof raw !== "string" ||
    raw.length > 1024 ||
    !/^https?:\/\/[^/?#]/.test(raw) ||
    /[^!-~]|\\/.test(raw)
  )
    return

  // Nothing X removes a route marker before parsing. Do not join fragments of a field.
  const hash = raw.indexOf("#")
  if (hash !== raw.lastIndexOf("#")) return
  if (hash !== -1 && hash !== raw.length - 1) {
    if (hash > raw.indexOf("?") || !["/", "?"].includes(raw[hash + 1])) return
  }
  let url: URL
  try {
    url = new URL(raw.replace("#", ""))
  } catch {
    return
  }
  if (url.username || url.password) return
  const fields = url.searchParams
  if (fields.size !== 3 || !/^[0-9a-f]{12}$/i.test(fields.get("M") ?? "")) return
  const product = fields.get("P") ?? ""
  const finish = fields.get("C") ?? ""
  if (!/^[0-9a-f]{8}$/i.test(product) || !/^\d{1,3}$/.test(finish) || Number(finish) > 255) return

  // P is already the catalogue prefix. Only C goes from decimal to a two-digit hex suffix.
  const sku = product + Number(finish).toString(16).padStart(2, "0")
  const { model, color, image } = identifyWatch("", sku)
  if (!model || !image) return
  return color ? { model, color, image } : { model, image }
}
