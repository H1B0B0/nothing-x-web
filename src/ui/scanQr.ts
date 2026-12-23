export async function scanQr(file: File) {
  if (file.size > 8 * 1024 * 1024 || !["image/png", "image/jpeg", "image/webp"].includes(file.type))
    throw Error("Choisissez une image PNG, JPEG ou WebP de 8 Mo maximum.")
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement("canvas")
    const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height))
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    const context = canvas.getContext("2d")!
    context.fillStyle = "white"
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const { decodeQR } = await import("qr/decode.js")
    return decodeQR(context.getImageData(0, 0, canvas.width, canvas.height), { format: "RGBA" })
  } finally {
    bitmap.close()
  }
}
