import type { Frame } from "../device/protocol.ts"

// Never treat a setting reply, battery change or known push as a TALK press.
export function candidate({ command, data }: Frame) {
  const code = command | 0x8000
  if (
    (code & 0xff00) !== 0xe000 ||
    [0xe001, 0xe003, 0xe00d, 0xe00e, 0xe019, 0xe01a, 0xe01c, 0xe029].includes(code) ||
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
