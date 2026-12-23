import { uploadPhoto } from "./photo.ts"
import { frames, importKey, sessionKey, Receiver, type Bytes, type Packet } from "./frames.ts"

const sentinel = () => Uint8Array.of(0xa5)
export const vendor = 0xffff
type Pending = {
  armed: boolean
  family: number
  command: number | null
  finish: (data?: Bytes) => void
  fail: () => void
}
const closed = "Session CMF interrompue."
// A single request at a time. CMF replies do not carry a request ID.
// Only matched replies from this GATT connection can advance setup.
export class Channel {
  private key?: CryptoKey
  private owner?: Bytes
  private rx?: BluetoothRemoteGATTCharacteristic
  private tx?: BluetoothRemoteGATTCharacteristic
  private decoder = new Receiver()
  private reading = Promise.resolve()
  private backlog = 0
  private pending?: Pending
  private confirmed = false
  private ended = false
  private lifetime = new AbortController()
  private subscribed = false
  private server: BluetoothRemoteGATTServer
  private onEnd: (message: string) => void
  onSetup?: (packet: Packet) => void
  onPulse?: (body: Bytes) => void
  onEvent?: (packet: Packet) => void
  onWorkout?: (packet: Packet) => void
  onFinder?: (start: boolean) => void
  constructor(server: BluetoothRemoteGATTServer, onEnd: (message: string) => void) {
    this.server = server
    this.onEnd = onEnd
  }
  private check() {
    if (this.ended || !this.server.connected) throw Error(closed)
  }
  private notify = () => {
    if (this.ended) return
    const value = this.rx?.value
    if (!value || !value.byteLength) return
    if (++this.backlog > 128 || value.byteLength > 4096) return this.close(closed)
    const expected = this.pending?.armed ? this.pending : undefined
    const event = this.onEvent
    const pulse = this.onPulse
    const finder = this.onFinder
    const workout = this.onWorkout
    const bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength).slice()
    this.reading = this.reading
      .then(async () => {
        this.backlog--
        if (!this.key || this.ended) return
        await this.decoder.push(bytes, this.key, (packet) => {
          if (this.ended) return
          const { family, command, body } = packet
          if (family === vendor && command === 0xa061) throw Error()
          const pending = this.pending
          if (
            pending?.armed &&
            pending === expected &&
            family === pending.family &&
            command === pending.command &&
            !(command === 0xa06b && body.length === 32)
          )
            pending.finish(body)
          else if (family === vendor && (command === 0xa078 || command === 0xa076)) {
            // Drop old notifications queued before the user opted in.
            if (workout && this.onWorkout === workout) workout(packet)
          } else if (family === 0x5b && command === 1) {
            // Finder events can arrive during music playback or a history transfer.
            // Discard events queued before consent or for a previous listener.
            if (finder && finder === this.onFinder && body.length === 1 && body[0] <= 1)
              finder(body[0] === 1)
          } else if (this.confirmed) {
            if ((family === 0x5c && command === 1) || (family === vendor && command === 6))
              this.onSetup?.(packet)
            else {
              // Bind health data to the listener active when the notification arrived.
              if (family === 0x53 && command === 1 && pulse && pulse === this.onPulse) pulse(body)
              if (event && event === this.onEvent) event(packet)
            }
          }
        })
      })
      .catch(() => this.close("Échange CMF non validé. Session fermée."))
  }
  async open(owner: Bytes) {
    const timer = setTimeout(() => this.close("Délai de connexion CMF dépassé."), 15000)
    try {
      this.check()
      this.owner = owner
      const key = await importKey(owner)
      this.check()
      this.key = key
      const service = await this.server.getPrimaryService(0xfff0)
      this.check()
      this.rx = await service.getCharacteristic(0xfff1)
      this.check()
      this.tx = await service.getCharacteristic(0xfff2)
      this.check()
      if (
        !(this.rx.properties.notify || this.rx.properties.indicate) ||
        !(this.tx.properties.write || this.tx.properties.writeWithoutResponse)
      )
        throw Error()
      this.rx.addEventListener("characteristicvaluechanged", this.notify)
      await this.rx.startNotifications()
      this.subscribed = true
      if (this.ended) {
        this.unsubscribe()
        throw Error(closed)
      }
      const identity = await this.request(
        vendor,
        0x8049,
        0x0049,
        Uint8Array.of(0xa5, ...new TextEncoder().encode("NX Web")),
      )
      if (!identity?.length) throw Error()
      const nonce = await this.request(vendor, 0x804b, 0x004c)
      if (!nonce) throw Error()
      const derived = await sessionKey(nonce, owner)
      this.check()
      this.key = derived
      const confirm = await this.request(vendor, 0x804d, 0x0004)
      if (!confirm) throw Error()
      this.check()
    } catch {
      this.close()
      throw Error("Session non établie. Vérifiez la montre, son autorisation et la clé d’association.")
    } finally {
      clearTimeout(timer)
      owner.fill(0)
      this.owner = undefined
    }
  }

  async request(
    family: number,
    command: number,
    reply: number | null,
    body: Bytes = sentinel(),
    timeout = 4500,
  ) {
    this.check()
    if (this.pending || !this.key || !this.tx) throw Error("Canal indisponible.")
    const tx = this.tx,
      key = this.key
    return new Promise<Bytes | undefined>((resolve, reject) => {
      let sent = false,
        received: Bytes | undefined
      const finish = (data?: Bytes) => {
        if (this.pending !== job) return
        // A battery report can follow the confirmation in the same notification,
        // before the final Bluetooth write promise has settled.
        if (data && family === vendor && command === 0x804d) this.confirmed = true
        if (data && !sent) {
          job.armed = false
          received = data
          return
        }
        clearTimeout(timer)
        this.pending = undefined
        resolve(data)
      }
      const job: Pending = {
        armed: false,
        family,
        command: reply,
        finish,
        fail: () => {
          clearTimeout(timer)
          this.pending = undefined
          reject(Error(closed))
        },
      }
      this.pending = job
      const timer = setTimeout(() => {
        if (!sent) this.close("Écriture Bluetooth interrompue.")
        else if (
          (family === 0x5c && (command === 1 || command === 2) && reply === 1) ||
          (family === vendor && (command === 0x8004 || command === 0x8006 || command === 0x906b))
        )
          finish()
        else if (family === vendor && command === 0x8005)
          this.close(
            "La montre n’a pas confirmé le transfert. Rouvrez la session pour éviter de mélanger les mesures.",
          )
        else
          this.close("Aucune confirmation de la montre. Session fermée pour éviter une réponse tardive.")
      }, timeout)
      const send = async () => {
        const chunks = await frames(key, { family, command, body })
        for (const [index, bytes] of chunks.entries()) {
          this.check()
          if (this.pending !== job) return
          job.armed = index === chunks.length - 1
          if (tx.properties.write) await tx.writeValueWithResponse(bytes)
          else await tx.writeValueWithoutResponse(bytes)
        }
        sent = true
        // Some commands trigger a stream rather than a single reply. Their
        // notifications belong to the stream listener, including early frames.
        if (reply === null || received) finish(received)
      }
      void send().catch(() => this.close("Écriture Bluetooth impossible. Session fermée."))
    })
  }
  async photo(full: ImageData, thumb: ImageData, style: number, progress: (percent: number) => void) {
    this.check()
    if (!this.key || this.pending) throw Error(closed)
    await uploadPhoto(this.server, this.key, this.lifetime.signal, full, thumb, style, progress)
  }
  private unsubscribe() {
    this.rx?.removeEventListener("characteristicvaluechanged", this.notify)
    if (this.subscribed && this.server.connected) void this.rx?.stopNotifications().catch(() => {})
    this.subscribed = false
  }
  close(message?: string) {
    if (this.ended) return
    this.ended = true
    this.lifetime.abort()
    this.owner?.fill(0)
    this.pending?.fail()
    this.key = undefined
    this.decoder = new Receiver()
    this.onSetup = undefined
    this.onPulse = undefined
    this.onEvent = undefined
    this.onWorkout = undefined
    this.onFinder = undefined
    this.unsubscribe()
    if (message) this.onEnd(message)
  }
}
