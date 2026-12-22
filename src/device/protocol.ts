// Wire format documented by radiance-project/ear-web, res/js/bluetooth_socket.js.
export type Frame = { command: number; data: Uint8Array; id: number }
export type Request = [command: number, data?: number[]]

function checksum(bytes: Uint8Array) {
  let crc = 65535
  for (const byte of bytes) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xa001 : 0)
  }
  return crc
}

export function encode(id: number, [command, data = []]: Request) {
  const bytes = new Uint8Array(10 + data.length)
  const view = new DataView(bytes.buffer)
  bytes.set([0x55, 0x60, 1])
  view.setUint16(3, command, true)
  view.setUint16(5, data.length, true)
  bytes[7] = id
  bytes.set(data, 8)
  view.setUint16(bytes.length - 2, checksum(bytes.subarray(0, -2)), true)
  return bytes
}

export class Decoder {
  private tail = new Uint8Array()
  push(chunk: Uint8Array) {
    const bytes = new Uint8Array(this.tail.length + chunk.length)
    bytes.set(this.tail)
    bytes.set(chunk, this.tail.length)
    const view = new DataView(bytes.buffer)
    const packets: Frame[] = []
    let pos = 0
    while (pos + 8 <= bytes.length) {
      if (bytes[pos] !== 0x55) {
        pos++
        continue
      }
      const size = view.getUint16(pos + 5, true)
      if (size > 2048) {
        pos++
        continue
      }
      const end = pos + 8 + size
      const withCrc = Boolean(bytes[pos + 1] & 0x20)
      const next = end + (withCrc ? 2 : 0)
      if (next > bytes.length) break
      if (withCrc && checksum(bytes.subarray(pos, end)) !== view.getUint16(end, true)) {
        pos++
        continue
      }
      packets.push({
        command: view.getUint16(pos + 3, true),
        id: bytes[pos + 7],
        data: bytes.slice(pos + 8, end),
      })
      pos = next
    }
    this.tail = bytes.slice(pos)
    return packets
  }
}
