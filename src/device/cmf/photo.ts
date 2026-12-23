import { crc32, Receiver, frames, type Bytes, type Packet } from "./frames.ts"
import { photoDial } from "../dial.ts"

const uuid = (end: string) => "02f00000-0000-0000-0000-00000000ffe" + end
const interrupted = "Envoi du cadran interrompu. Vérifiez la montre avant un nouvel essai."
const invalid = "Demande de cadran inattendue. Envoi interrompu."
export function photoHeader(size: number, style: number) {
  if (
    !Number.isInteger(style) ||
    style < 0 ||
    style > 4 ||
    !Number.isInteger(size) ||
    size <= 0 ||
    size > 600000
  )
    throw Error(invalid)
  const out = new Uint8Array(28).fill(255)
  out[0] = 1
  const v = new DataView(out.buffer)
  v.setUint32(1, size)
  out.set([1, 1, 1], 9)
  v.setUint16(12, style)
  v.setUint16(14, 56)
  v.setUint16(16, 77)
  return out
}

// Only answer contiguous requests from the watch. Every chunk stays within
// the image generated in this tab. The photo data path has its own F5 format.
export function photoChunks(data: Bytes, offset: number, request: Bytes) {
  if (request.length !== 9 || request[8] > 100) throw Error(invalid)
  const v = new DataView(request.buffer, request.byteOffset, 9)
  const start = v.getUint32(0),
    length = v.getUint32(4)
  if (start !== offset || !length || length > 65536 || start + length > data.length) throw Error(invalid)
  const limit = 160
  const count = Math.ceil(length / limit)
  const chunks = Array.from({ length: count }, (_, i) => {
    const part = data.subarray(start + i * limit, start + Math.min(length, (i + 1) * limit))
    const out = new Uint8Array(15 + part.length)
    out[0] = 0xf5
    const header = new DataView(out.buffer)
    // Phone-to-watch plaintext chunks include the little-endian CRC32 tail.
    ;[part.length + 4, 0xffff, count, i + 1, 0x9064].forEach((value, k) =>
      header.setUint16(1 + k * 2, value),
    )
    out.set(part, 11)
    header.setUint32(11 + part.length, crc32(part), true)
    return out
  })
  return { chunks, end: start + length }
}
export async function uploadPhoto(
  server: BluetoothRemoteGATTServer,
  key: CryptoKey,
  signal: AbortSignal,
  full: ImageData,
  thumb: ImageData,
  style: number,
  progress: (percent: number) => void,
) {
  const data = photoDial("D398", full, thumb)
  const header = photoHeader(data.length, style)
  const receiver = new Receiver()
  const scope = new AbortController()
  const cancel = AbortSignal.any([signal, scope.signal, AbortSignal.timeout(360000)])
  let rx: BluetoothRemoteGATTCharacteristic | undefined
  let tx: BluetoothRemoteGATTCharacteristic | undefined
  let state: "begin" | "header" | "data" | "done" = "begin"
  let offset = 0,
    queued = 0,
    requests = 0
  let timer: ReturnType<typeof setTimeout>
  let pending: Promise<void> | undefined
  let complete!: () => void
  const done = new Promise<void>((resolve, reject) => {
    complete = resolve
    cancel.addEventListener("abort", () => reject(Error(interrupted)), { once: true })
  })
  function arm() {
    clearTimeout(timer)
    timer = setTimeout(() => scope.abort(), 20000)
  }
  async function send(chunk: Bytes) {
    cancel.throwIfAborted()
    if (!tx || !server.connected) throw Error(interrupted)
    if (tx.properties.write) await tx.writeValueWithResponse(chunk)
    else await tx.writeValueWithoutResponse(chunk)
    cancel.throwIfAborted()
    arm()
  }
  async function control(command: number, body: Bytes = Uint8Array.of(0xa5)) {
    for (const chunk of await frames(key, { family: 0xffff, command, body })) await send(chunk)
  }
  async function receive({ family, command, body }: Packet) {
    cancel.throwIfAborted()
    if (family !== 0xffff) throw Error(invalid)
    if (state === "begin" && command === 0x52 && body[0] === 1) {
      state = "header"
      return control(0x9063, header)
    }
    if (state === "header" && command === 0xa063 && body[0] === 1) {
      state = "data"
      return
    }
    if (state !== "data") throw Error(invalid)
    if (command === 0xa064 && ++requests <= 8192) {
      const { chunks, end } = photoChunks(data, offset, body)
      for (const chunk of chunks) await send(chunk)
      offset = end
      progress(Math.floor((99 * offset) / data.length))
      return
    }
    if (command !== 0xa065 || body[0] !== 1 || offset !== data.length) throw Error(invalid)
    state = "done"
    await control(0x9065)
    complete()
  }
  function notify() {
    if (!pending || cancel.aborted || !rx?.value) return
    if (++queued > 20 || rx.value.byteLength > 4096) return scope.abort()
    const bytes = new Uint8Array(rx.value.buffer, rx.value.byteOffset, rx.value.byteLength).slice()
    pending = pending
      .then(async () => {
        queued--
        cancel.throwIfAborted()
        const packets: Packet[] = []
        await receiver.push(bytes, key, (p) => packets.push(p))
        for (const p of packets) await receive(p)
      })
      .catch(() => scope.abort())
  }
  async function begin() {
    cancel.throwIfAborted()
    const service = await server.getPrimaryService(uuid("0"))
    cancel.throwIfAborted()
    rx = await service.getCharacteristic(uuid("2"))
    cancel.throwIfAborted()
    tx = await service.getCharacteristic(uuid("1"))
    cancel.throwIfAborted()
    if (
      !(rx.properties.notify || rx.properties.indicate) ||
      !(tx.properties.write || tx.properties.writeWithoutResponse)
    )
      throw Error(interrupted)
    rx.addEventListener("characteristicvaluechanged", notify)
    await rx.startNotifications()
    if (cancel.aborted) {
      await rx.stopNotifications()
      return
    }
    pending = control(0x8052)
    await pending
  }
  arm()
  void begin().catch(() => scope.abort())
  try {
    await done
  } finally {
    scope.abort()
    clearTimeout(timer!)
    rx?.removeEventListener("characteristicvaluechanged", notify)
    if (rx && server.connected) void rx.stopNotifications().catch(() => {})
    data.fill(0)
  }
}
