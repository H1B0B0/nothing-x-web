import type { WatchModel } from "./watchModels.ts"

// Android watch_white_list.json. The two round models have different protocols.
export const dialSizes = {
  D395: { width: 410, height: 502, thumbWidth: 300, thumbHeight: 368, protocol: 1 },
  D398: { width: 466, height: 466, thumbWidth: 270, thumbHeight: 270, protocol: 2 },
  D399: { width: 466, height: 466, thumbWidth: 270, thumbHeight: 270, protocol: 3 },
} satisfies Record<WatchModel["id"], object>

// Raw LZ4 block with a final literal run, without a frame or dictionary.
// A literal-only block is lossless and has a strictly bounded output length.
function photoBlock(image: ImageData, size: number, tag: number) {
  if (image.width !== size || image.height !== size || image.data.length !== size * size * 4)
    throw Error("Taille de cadran incorrecte.")
  const length = size * size * 2
  const extra = Math.floor((length - 15) / 255)
  const result = new Uint8Array(8 + 2 + extra + length)
  const view = new DataView(result.buffer)
  view.setUint32(0, tag, true)
  view.setUint32(4, result.length - 8, true)
  result[8] = 0xf0
  result.fill(255, 9, 9 + extra)
  result[9 + extra] = (length - 15) % 255
  const r = size / 2
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if ((x + 0.5 - r) ** 2 + (y + 0.5 - r) ** 2 > r * r) continue
      const i = y * size + x
      const p = i * 4
      const rgb =
        ((image.data[p] >> 3) << 11) | ((image.data[p + 1] >> 2) << 5) | (image.data[p + 2] >> 3)
      view.setUint16(10 + extra + i * 2, rgb, true)
    }
  }
  return result
}

// CMF Watch Pro 2 custom photo background only. Clock settings are negotiated
// separately at transfer time. This code never starts a transfer.
export function photoDial(model: WatchModel["id"], full: ImageData, thumb: ImageData) {
  if (model !== "D398") throw Error("Format de cadran non vérifié sur cette montre.")
  const screen = photoBlock(full, 466, 0x3a474804)
  const preview = photoBlock(thumb, 270, 0x21c43804)
  const data = new Uint8Array(24 + screen.length + preview.length)
  const view = new DataView(data.buffer)
  view.setUint32(0, 0xa5c48d6c, true)
  view.setUint32(4, 18, true)
  view.setUint32(16, screen.length, true)
  data.set(screen, 20)
  data.set(preview, 20 + screen.length)
  view.setUint32(data.length - 4, 0xa5c48d6c, true)
  return data
}
