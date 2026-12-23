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

// D398. Preserve the raw repeat mask and flags until weekdays and one-off
// behaviour have been confirmed. A malformed record must never look enabled.
export function alarmRecord(bytes: Uint8Array) {
  if (bytes.length !== 40 || bytes[5] > 1) return
  const seconds = viewOf(bytes).getUint32(0)
  if (seconds >= 86400) return
  const label = bytes.subarray(8)
  const end = label.indexOf(0)
  try {
    const name = new TextDecoder("utf-8", { fatal: true }).decode(
      end < 0 ? label : label.subarray(0, end),
    )
    if (/[\p{Cc}\p{Cf}]/u.test(name)) return
    return { seconds, index: bytes[4], enabled: bytes[5] === 1, repeat: bytes[6], flags: bytes[7], name }
  } catch {
    return
  }
}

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
