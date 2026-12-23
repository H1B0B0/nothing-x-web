// Offline, single-record parsers. Inputs are already-decoded application data,
// never a raw BLE packet. No transport, session or write functions live here.
// Sources and limits for each record are in docs/research/README.md.
const viewOf = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

export function watchHeader(frame: Uint8Array) {
  if (frame.length < 11 || frame[0] !== 0xf5) return
  const view = viewOf(frame)
  const length = view.getUint16(1)
  const count = view.getUint16(5)
  const index = view.getUint16(7)
  if (length !== frame.length - 11 || index < 1 || index > count) return
  return { length, family: view.getUint16(3), count, index, command: view.getUint16(9) }
}

export { alarmRecord } from "../../src/device/cmf/records.ts"

export function reminderRecord(bytes: Uint8Array) {
  if (bytes.length !== 11 || bytes[0] > 1) return
  const view = viewOf(bytes)
  return {
    enabled: bytes[0] === 1,
    intervalMinutes: view.getUint16(1, true),
    quietStart: view.getUint32(3, true),
    quietEnd: view.getUint32(7, true),
  }
}

export function targetRecord(bytes: Uint8Array) {
  if (bytes.length !== 10) return
  const view = viewOf(bytes)
  return { steps: view.getUint32(0), metres: view.getUint32(4), kcal: view.getUint16(8) }
}
