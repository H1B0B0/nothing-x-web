import { variant } from "./variants.ts"

const service = "df21fe2c-2515-4fdb-8886-f12c4d67927c"

// Google Fast Pair Message Stream, Device Information / Model ID.
// Serial reads may split a message or include several messages at once.
export class ModelReader {
  private tail = new Uint8Array()
  push(chunk: Uint8Array) {
    const data = new Uint8Array(this.tail.length + chunk.length)
    data.set(this.tail)
    data.set(chunk, this.tail.length)
    let offset = 0
    while (offset + 4 <= data.length) {
      const length = data[offset + 2] * 256 + data[offset + 3]
      if (length > 4096) throw Error("Message Fast Pair invalide.")
      const end = offset + 4 + length
      if (end > data.length) break
      if (data[offset] === 3 && data[offset + 1] === 1 && length === 3) {
        const id = Array.from(data.subarray(offset + 4, end), (b) => b.toString(16).padStart(2, "0"))
          .join("")
          .toUpperCase()
        const product = variant(id)
        if (!product) throw Error("Modèle inconnu. Choisissez-le dans la liste.")
        return product
      }
      offset = end
    }
    this.tail = data.slice(offset)
  }
}

async function readProduct(signal: AbortSignal) {
  const port = await navigator.serial.requestPort({
    allowedBluetoothServiceClassIds: [service],
    filters: [{ bluetoothServiceClassId: service }],
  })
  signal.throwIfAborted()
  await port.open({ baudRate: 9600 })
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined
  const stop = () => {
    void reader?.cancel().catch(() => {})
  }
  try {
    signal.throwIfAborted()
    reader = port.readable!.getReader()
    signal.addEventListener("abort", stop)
    const decoder = new ModelReader()
    while (!signal.aborted) {
      const { value, done } = await reader.read()
      if (done) break
      const product = decoder.push(value)
      if (product) return product
    }
    throw Error("Aucun identifiant reçu. Choisissez votre modèle ci-dessous.")
  } finally {
    signal.removeEventListener("abort", stop)
    await reader?.cancel().catch(() => {})
    reader?.releaseLock()
    await port.close().catch(() => {})
  }
}

export async function identify(cancel: AbortSignal) {
  const signal = AbortSignal.any([cancel, AbortSignal.timeout(20000)])
  return Promise.race([
    readProduct(signal),
    new Promise<never>((_, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true })
    }),
  ])
}
