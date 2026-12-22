import type { Frame } from "../device/protocol.ts"

// Never treat a setting reply, battery change or known push as a TALK press.
export function candidate({ command, data }: Frame) {
  const code = command | 0x8000
  if (
    (code & 0xff00) !== 0xe000 ||
    [0xe001, 0xe002, 0xe003, 0xe00d, 0xe00e, 0xe019, 0xe01a, 0xe01c, 0xe029].includes(code) ||
    !data.length ||
    data.length > 4
  )
    return
  return [code.toString(16), ...Array.from(data, (x) => x.toString(16).padStart(2, "0"))].join(" ")
}

export function matchingPair(samples: string[]) {
  const [down, up, down2, up2] = samples
  if (
    samples.length === 4 &&
    down !== up &&
    down === down2 &&
    up === up2 &&
    down.slice(0, 4) === up.slice(0, 4)
  )
    return { down, up }
}

// Only report metadata. Repeated short notifications get the same local label,
// so a user can share a sequence without disclosing any payload bytes.
export function createProbe() {
  const started = performance.now()
  const labels = new Map<string, number>()
  const rows: string[] = []
  let count = 0
  let responded = false
  let notifications = 0
  return {
    add({ command, data }: Frame) {
      count++
      if ((command & 0x7f00) === 0x6000) notifications++
      if (data.length && [0xc007, 0xc042].includes(command | 0x8000)) responded = true
      if (rows.length >= 48) return
      const code = command.toString(16).padStart(4, "0")
      let label = ""
      if ((command & 0x7f00) === 0x6000 && data.length <= 32) {
        const key = code + "/" + data.join(",")
        if (!labels.has(key)) labels.set(key, labels.size + 1)
        label = " #" + labels.get(key)
      }
      rows.push(
        Math.round(performance.now() - started) +
          " ms · 0x" +
          code +
          " · " +
          data.length +
          " octets" +
          label,
      )
    },
    summary() {
      return [
        "Trames reçues · " + count,
        "Notifications · " + notifications,
        ...rows,
        ...(count > rows.length ? ["…"] : []),
      ].join("\n")
    },
    get notifications() {
      return notifications
    },
    get responded() {
      return responded
    },
    get count() {
      return count
    },
  }
}
