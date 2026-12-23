import type { Request } from "./protocol.ts"

type Host = { name: string; owner: boolean; connected: boolean; address: number[] }
export type Source = Omit<Host, "address"> & { canChange: boolean }
export type SourceList = { sources: Source[]; busy: boolean; message: string }

// EarDualList (Android) and Ear (web). The high length bit denotes a clipped
// 31-byte UTF-8 name. Never use a decoded name as the device identity.
export function readHosts(data: Uint8Array) {
  if (data.length < 3 || data[2] > 32) return
  const hosts: Host[] = []
  let pos = 3
  for (let i = 0; i < data[2]; i++) {
    if (pos + 8 > data.length) return
    const flags = data[pos],
      address = [...data.slice(pos + 1, pos + 7)]
    if ((flags & 0xee) !== 0 || address.every((n) => n === 0) || address.every((n) => n === 255)) return
    const field = data[pos + 7],
      clipped = !!(field & 128),
      length = clipped ? 31 : field
    pos += 8
    if (length > 31 || pos + length > data.length) return
    const name = new TextDecoder()
      .decode(data.subarray(pos, pos + length))
      .replace(/[\p{Cc}\p{Cf}]/gu, "")
      .trim()
    hosts.push({
      name: (clipped ? name.replace(/�$/, "") + "…" : name) || "Appareil sans nom",
      owner: !!(flags & 16),
      connected: !!(flags & 1),
      address,
    })
    pos += length
  }
  if (pos === data.length) return hosts
}

const key = (h: Host) => h.address.join(".")
function canChange(hosts: Host[], target: Host) {
  const owners = hosts.filter((h) => h.owner)
  const count = hosts.filter((h) => h.connected).length
  return (
    owners.length === 1 &&
    owners[0].connected &&
    !target.owner &&
    count <= 2 &&
    (target.connected || count < 2)
  )
}

// One reader per open settings panel. All I/O goes through the audio session's
// existing writer. Forget the private addresses as soon as the panel closes.
export class Multipoint {
  private hosts: Host[] = []
  private pending?: Request
  private inFlight?: Request
  private pages = 0
  private invalidated = false
  private expected?: { key: string; connected: boolean }
  private timer?: number
  private listener?: (state: SourceList) => void
  private current: Source[] = []
  private wake: () => void
  constructor(wake: () => void) {
    this.wake = wake
  }
  open(listener: (state: SourceList) => void) {
    this.close()
    this.listener = listener
    this.refresh()
    return () => {
      if (this.listener === listener) this.close()
    }
  }
  close() {
    clearTimeout(this.timer)
    this.timer = undefined
    this.current = []
    this.listener = undefined
    this.pending = undefined
    this.inFlight = undefined
    this.expected = undefined
    this.invalidated = false
    this.hosts = []
  }
  private publish(busy: boolean, message = "") {
    this.current = this.hosts.map((h) => ({
      name: h.name,
      owner: h.owner,
      connected: h.connected,
      canChange: !busy && canChange(this.hosts, h),
    }))
    this.listener?.({ busy, message, sources: this.current })
  }
  private queue(request: Request) {
    this.pending = request
    this.publish(true)
    this.wake()
  }
  refresh() {
    if (!this.listener || this.pending || this.inFlight || this.timer !== undefined) return
    this.invalidated = false
    this.pages = 0
    this.hosts = []
    this.queue([0xc028, [0]])
  }
  change(index: number, source: Source) {
    const target = this.hosts[index]
    if (
      !this.listener ||
      this.pending ||
      this.inFlight ||
      this.timer !== undefined ||
      !target ||
      !source.canChange ||
      this.current[index] !== source ||
      !canChange(this.hosts, target)
    )
      return
    const connected = !target.connected
    this.expected = { key: key(target), connected }
    this.queue([0xf01b, [+connected, ...target.address]])
  }
  get queued() {
    return !!this.pending
  }
  next() {
    const request = this.pending
    this.pending = undefined
    this.inFlight = request
    return request
  }
  private later(ms: number) {
    this.timer = window.setTimeout(() => {
      this.timer = undefined
      this.refresh()
    }, ms)
  }
  sent(request: Request) {
    if (!this.listener || this.inFlight !== request) return
    this.inFlight = undefined
    // A write acknowledgement does not confirm the remote host actually joined.
    if (request[0] === 0xf01b) this.later(650)
    else this.finish(true)
  }
  private finish(failed = false) {
    if (this.invalidated) {
      this.later(200)
      return
    }
    const expected = this.expected
    this.expected = undefined
    if (failed) {
      if (this.hosts.length > 0) {
        this.listener?.({
          busy: false,
          message: "Lecture incomplète. Actualisez pour gérer les connexions.",
          sources: this.current,
        })
        return
      }
      this.publish(false, "Liste indisponible. Réessayez lorsque les appareils sont à proximité.")
    } else if (
      expected &&
      !this.hosts.some((h) => key(h) === expected.key && h.connected === expected.connected)
    ) {
      this.publish(false, "Changement non confirmé. Actualisez dans quelques secondes.")
    } else this.publish(false)
  }
  onEvent() {
    if (!this.listener || this.timer !== undefined) return
    if (this.pending?.[0] === 0xf01b) {
      this.pending = undefined
      this.expected = undefined
    }
    if (this.pending || this.inFlight) {
      this.invalidated = true
      return
    }
    this.publish(true)
    this.later(200)
  }
  receive(bytes: Uint8Array) {
    if (this.inFlight?.[0] !== 0xc028 || !this.listener) return
    this.inFlight = undefined
    const page = readHosts(bytes)
    if (!page) {
      this.finish(true)
      return
    }
    const before = this.hosts.length
    for (const host of page) {
      const index = this.hosts.findIndex((h) => key(h) === key(host))
      if (index === -1) this.hosts.push(host)
      else this.hosts[index] = host
    }
    // Some revisions always repeat their final page. Stop on no progress.
    if (this.hosts.length === before) this.finish()
    else if (++this.pages >= 20 || this.hosts.length > 32) this.finish(true)
    else this.queue([0xc028, [this.hosts.length]])
  }
}
