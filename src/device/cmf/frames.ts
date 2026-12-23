// Existing CMF command-channel wire format, for previously paired watches only.
// The protocol fixes the IV. Never use these parameters for application storage.
const cipher = {
  name: "AES-CBC",
  iv: Uint8Array.of(
    0x50,
    0x51,
    0x52,
    0x53,
    0x54,
    0x55,
    0x56,
    0x57,
    0x60,
    0x61,
    0x62,
    0x63,
    0x64,
    0x65,
    0x66,
    0x5a,
  ),
}
export type Bytes = Uint8Array<ArrayBuffer>
export type Packet = { family: number; command: number; body: Bytes }
export function parseOwnerKey(value: string) {
  const hex = value.trim().replace(/^0x/i, "")
  if (!/^[\da-f]{32}$/i.test(hex))
    throw Error("La clé d’association doit contenir 32 caractères hexadécimaux.")
  return Uint8Array.from(hex.match(/../g)!, (v) => parseInt(v, 16))
}
export function importKey(bytes: Bytes) {
  if (bytes.length !== 16) throw Error()
  return crypto.subtle.importKey("raw", bytes, "AES-CBC", false, ["encrypt", "decrypt"])
}
export async function sessionKey(nonce: Bytes, owner: Bytes) {
  if (!nonce.length || nonce.length > 64 || owner.length !== 16) throw Error()
  const input = new Uint8Array(nonce.length + 16)
  input.set(nonce)
  input.set(owner, nonce.length)
  try {
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", input))
    try {
      return await importKey(hash.subarray(0, 16))
    } finally {
      hash.fill(0)
    }
  } finally {
    input.fill(0)
  }
}
export function crc32(data: Uint8Array) {
  let crc = -1
  for (const byte of data) {
    crc ^= byte
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  return ~crc >>> 0
}
export async function frames(key: CryptoKey, { family, command, body }: Packet) {
  // Keep each characteristic value within 171 bytes, including the F5 header.
  const limit = 155
  if (body.length > 4096) throw Error()
  const count = Math.max(1, Math.ceil(body.length / limit))
  const result: Bytes[] = []
  for (let i = 0; i < count; i++) {
    const part = body.subarray(i * limit, (i + 1) * limit)
    const plain = new Uint8Array(part.length + 4)
    plain.set(part)
    new DataView(plain.buffer).setUint32(part.length, crc32(part), true)
    const encrypted = part.length ? await crypto.subtle.encrypt(cipher, key, plain) : new ArrayBuffer(0)
    const bytes = new Uint8Array(11 + encrypted.byteLength)
    bytes[0] = 0xf5
    const view = new DataView(bytes.buffer)
    ;[encrypted.byteLength, family, count, i + 1, command].forEach((n, j) =>
      view.setUint16(1 + j * 2, n),
    )
    bytes.set(new Uint8Array(encrypted), 11)
    result.push(bytes)
  }
  return result
}

// Feed notifications serially. Reject holes or overlapping messages instead
// of splicing fragments from two different responses into a single record.
export class Receiver {
  private rest = new Uint8Array()
  private partial = new Map<number, { count: number; parts: Bytes[] }>()
  async push(bytes: Bytes, key: CryptoKey, receive: (packet: Packet) => void) {
    if (bytes.length > 4096) throw Error()
    const buffer = new Uint8Array(this.rest.length + bytes.length)
    buffer.set(this.rest)
    buffer.set(bytes, this.rest.length)
    let offset = 0
    while (buffer.length - offset >= 11) {
      const view = new DataView(buffer.buffer, offset)
      const length = view.getUint16(1)
      const family = view.getUint16(3),
        count = view.getUint16(5),
        index = view.getUint16(7),
        command = view.getUint16(9)
      if (
        view.getUint8(0) !== 0xf5 ||
        length > 512 ||
        length % 16 ||
        !index ||
        index > count ||
        count > 256
      )
        throw Error()
      if (buffer.length - offset < 11 + length) break
      offset += 11
      let part = new Uint8Array()
      if (length) {
        const plain = await crypto.subtle.decrypt(cipher, key, buffer.subarray(offset, offset + length))
        if (plain.byteLength < 4) throw Error()
        part = new Uint8Array(plain, 0, plain.byteLength - 4)
        if (crc32(part) !== new DataView(plain).getUint32(part.length, true)) throw Error()
      } else if (count !== 1) throw Error()
      offset += length
      const id = family * 65536 + command
      const message = this.partial.get(id) ?? { count, parts: [] }
      if (message.count !== count || message.parts.length + 1 !== index) throw Error()
      message.parts.push(part)
      if (index < count) {
        this.partial.set(id, message)
        if (this.partial.size > 8) throw Error()
        continue
      }
      this.partial.delete(id)
      const body = new Uint8Array(message.parts.reduce((n, p) => n + p.length, 0))
      let cursor = 0
      for (const chunk of message.parts) {
        body.set(chunk, cursor)
        cursor += chunk.length
      }
      receive({ family, command, body })
    }
    this.rest = buffer.slice(offset)
  }
}
