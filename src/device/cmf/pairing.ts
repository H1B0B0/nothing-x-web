// User-initiated Watch Pro 2 enrollment. See docs/research/watch-pairing.md.
// The two plaintext messages are isolated from the encrypted command decoder.
import { pairingChannel } from "../watchChannels.ts"
import { crc32, parseOwnerKey, type Bytes } from "./frames.ts"

const unavailable =
  "Jumelage indisponible. Réveillez la montre et vérifiez qu’elle est en mode association."
const denied = "Jumelage refusé. Vérifiez la demande sur la montre et son association actuelle."
const invalid = "La réponse de la montre ne correspond pas à cette demande."
const access =
  "Jumelage indisponible. Utilisez « Rechercher à proximité » pour autoriser le nouveau service Bluetooth."
type Link = { rx: BluetoothRemoteGATTCharacteristic; tx: BluetoothRemoteGATTCharacteristic }

async function channel(
  server: BluetoothRemoteGATTServer,
  { id, receive, send }: { id: string | number; receive: string | number; send: string | number },
): Promise<Link> {
  const service = await server.getPrimaryService(id)
  const rx = await service.getCharacteristic(receive)
  const tx = await service.getCharacteristic(send)
  if (
    !(rx.properties.notify || rx.properties.indicate) ||
    !(tx.properties.write || tx.properties.writeWithoutResponse)
  )
    throw Error(unavailable)
  return { rx, tx }
}

// One outstanding request. A notification can arrive before the write resolves.
// No retry on rejection, disconnect, timeout or an unexpected frame.
async function exchange(
  { rx, tx }: Link,
  signal: AbortSignal,
  request: Bytes,
  parse: (data: Bytes) => Bytes | undefined,
) {
  signal.throwIfAborted()
  let buffered = new Uint8Array()
  let done = false
  let resolve!: (value: Bytes) => void
  let reject!: (reason: unknown) => void
  const reply = new Promise<Bytes>((ok, fail) => {
    resolve = ok
    reject = fail
  })
  function abort() {
    reject(signal.reason)
  }
  function notify() {
    if (done || signal.aborted) return
    const view = rx.value
    if (!view?.byteLength) return
    try {
      if (buffered.length + view.byteLength > 128) throw Error(invalid)
      const next = new Uint8Array(buffered.length + view.byteLength)
      next.set(buffered)
      next.set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength), buffered.length)
      buffered.fill(0)
      buffered = next
      const result = parse(buffered)
      if (result) {
        done = true
        resolve(result)
      }
    } catch (error) {
      done = true
      reject(error)
    }
  }
  await rx.startNotifications()
  try {
    signal.throwIfAborted()
    signal.addEventListener("abort", abort, { once: true })
    rx.addEventListener("characteristicvaluechanged", notify)
    const write = tx.properties.write
      ? tx.writeValueWithResponse(request)
      : tx.writeValueWithoutResponse(request)
    const [, result] = await Promise.all([write, reply])
    signal.throwIfAborted()
    return result
  } finally {
    buffered.fill(0)
    signal.removeEventListener("abort", abort)
    rx.removeEventListener("characteristicvaluechanged", notify)
    await rx.stopNotifications().catch(() => {})
  }
}

function confirmation(data: Bytes) {
  const text = new TextDecoder().decode(data).trim()
  const accepted = /^GETSECRET:([a-f0-9]{32}),OK$/i.exec(text)
  if (accepted) return parseOwnerKey(accepted[1])
  if ("GETSECRET:".startsWith(text) || /^GETSECRET:(?:[a-f0-9]{0,32}|[a-f0-9]{32},O?)$/i.test(text))
    return
  throw Error(denied)
}

function challengeReply(data: Bytes) {
  if (data.length < 11) return
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  if (
    data[0] !== 0xf5 ||
    view.getUint16(3) !== 0xffff ||
    view.getUint16(5) !== 1 ||
    view.getUint16(7) !== 1
  )
    throw Error(invalid)
  if (view.getUint16(9) === 0xa061) throw Error(denied)
  if (view.getUint16(9) !== 0x0048 || view.getUint16(1) !== 52) throw Error(invalid)
  if (data.length < 59) return
  // Some D398 firmware counts the CRC in the length but omits it on the wire.
  const body = data.slice(11, 59)
  if (data.length !== 59 && (data.length !== 63 || view.getUint32(59, true) !== crc32(body)))
    throw Error(invalid)
  return body
}

async function digest(...parts: Bytes[]) {
  const bytes = new Uint8Array(parts.length * 16)
  parts.forEach((value, i) => bytes.set(value, i * 16))
  try {
    return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))
  } finally {
    bytes.fill(0)
  }
}

async function enroll(
  server: BluetoothRemoteGATTServer,
  signal: AbortSignal,
  progress: (message: string) => void,
) {
  const commands = await channel(server, { id: 0xfff0, receive: 0xfff1, send: 0xfff2 })
  const pairing = await channel(server, pairingChannel)
  signal.throwIfAborted()
  progress("Confirmez le jumelage sur votre Watch Pro 2.")
  const code = await exchange(pairing, signal, new TextEncoder().encode("AT GETSECRET"), confirmation)
  const request = new Uint8Array(63)
  try {
    signal.throwIfAborted()
    progress("Vérification de la montre…")
    request.set([0xf5, 0, 52, 0xff, 0xff, 0, 1, 0, 1, 0x80, 0x47])
    const local = crypto.getRandomValues(request.subarray(11, 27))
    request.set(await digest(local, code), 27)
    new DataView(request.buffer).setUint32(59, crc32(request.subarray(11, 59)), true)
    const response = await exchange(commands, signal, request, challengeReply)
    const remote = response.subarray(0, 16)
    const proof = await digest(remote, code)
    let diff = 0
    for (let i = 0; i < 32; i++) diff |= proof[i] ^ response[16 + i]
    if (diff || local.every((v, i) => v === remote[i])) throw Error(invalid)
    const key = await digest(local, remote, code)
    try {
      signal.throwIfAborted()
      return key.slice(0, 16)
    } finally {
      key.fill(0)
    }
  } finally {
    code.fill(0)
    request.fill(0)
  }
}

export async function pairD398(
  server: BluetoothRemoteGATTServer,
  cancel: AbortSignal,
  progress: (message: string) => void,
) {
  const signal = AbortSignal.any([cancel, AbortSignal.timeout(45_000)])
  signal.throwIfAborted()
  let stop!: () => void
  const aborted = new Promise<never>((_, reject) => {
    stop = () => reject(signal.reason)
    signal.addEventListener("abort", stop, { once: true })
  })
  try {
    return await Promise.race([enroll(server, signal, progress), aborted])
  } catch (error) {
    if (signal.aborted) throw Error("Jumelage interrompu. Aucune nouvelle demande ne sera envoyée.")
    if (error instanceof DOMException && ["NotAllowedError", "SecurityError"].includes(error.name))
      throw Error(access)
    if (error instanceof Error && [denied, invalid].includes(error.message)) throw error
    throw Error(unavailable)
  } finally {
    signal.removeEventListener("abort", stop)
  }
}
