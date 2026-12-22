import { Decoder, encode, type Request, type Frame } from "./protocol.ts"
import type { Model } from "./models.ts"
import { decode, queries, update, type State, type Change } from "./settings.ts"

const service = "aeac4a03-dff5-498f-843a-34487cf133eb"
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export async function choosePort() {
  if (!navigator.serial)
    throw Error("Utilisez Chrome sur Android ou sur ordinateur en HTTPS ou sur localhost.")
  const options = {
    allowedBluetoothServiceClassIds: [service],
    filters: [{ bluetoothServiceClassId: service }],
  }
  return navigator.serial.requestPort(options)
}

export class Session {
  private model: Model
  private port: SerialPort
  private reader?: ReadableStreamDefaultReader<Uint8Array>
  private reading?: Promise<void>
  private queue = Promise.resolve()
  private closed = false
  private id = 0
  private state: State = {}
  private timer?: number
  private timeout?: number
  private ready = false
  private handleDisconnect = () => this.lost()
  onData: (state: State) => void = () => {}
  onLost: () => void = () => {}
  onEvent: (frame: Frame) => void = () => {}
  onWarning: (message: string) => void = () => {}

  constructor(port: SerialPort, model: Model) {
    this.port = port
    this.model = model
  }
  async start() {
    this.port.addEventListener("disconnect", this.handleDisconnect)
    this.timeout = window.setTimeout(() => this.lost(), 10000)
    await this.port.open({ baudRate: 9600, bufferSize: 4096 })
    if (this.closed) {
      await this.port.close()
      return
    }
    this.reader = this.port.readable!.getReader()
    this.reading = this.listen(this.reader)
    this.refresh()
    // A silent Bluetooth drop doesn't always close the stream.
    this.timer = window.setInterval(() => {
      this.timeout = window.setTimeout(() => this.lost(), 10000)
      this.checkLink()
    }, 60000)
  }

  checkLink() {
    this.send([this.state.firmware ? 0xc042 : 0xc007])
  }
  refresh() {
    for (const command of queries(this.model)) this.send([command])
  }
  change(change: Change) {
    const { write, read, patch } = update(this.model, this.state, change)
    this.send(write)
    this.send([read], () => {
      const [key] = Object.keys(patch) as (keyof State)[]
      window.setTimeout(() => {
        if (!this.closed && JSON.stringify(this.state[key]) !== JSON.stringify(patch[key]))
          this.onWarning("Réglage non confirmé. La valeur affichée est celle de l’appareil.")
      }, 1200)
    })
  }

  private send(request: Request, after?: () => void) {
    this.queue = this.queue
      .then(async () => {
        if (this.closed) return
        const writer = this.port.writable!.getWriter()
        this.id = (this.id % 255) + 1
        try {
          await writer.write(encode(this.id, request))
        } finally {
          writer.releaseLock()
        }
        after?.()
        await delay(request[0] >= 0xf000 ? 250 : 100)
      })
      .catch(() => this.lost())
  }

  private async listen(reader: ReadableStreamDefaultReader<Uint8Array>) {
    const decoder = new Decoder()
    try {
      while (!this.closed) {
        const { value, done } = await reader.read()
        if (done) break
        for (const frame of decoder.push(value)) {
          if (this.closed) break
          const patch = decode(frame, this.state)
          if (Object.keys(patch).length) {
            this.state = { ...this.state, ...patch }
            if (patch.firmware || (patch.battery && Object.keys(patch.battery).length > 0)) {
              clearTimeout(this.timeout)
              this.ready = true
            }
            if (this.ready) this.onData(this.state)
          }
          this.onEvent(frame)
        }
      }
    } catch {
      /* A device may be disconnected at any time. */
    } finally {
      reader.releaseLock()
      this.lost()
    }
  }
  private lost() {
    if (this.closed) return
    void this.close()
    this.onLost()
  }
  async close() {
    if (this.closed) return
    this.closed = true
    this.port.removeEventListener("disconnect", this.handleDisconnect)
    clearInterval(this.timer)
    clearTimeout(this.timeout)
    await this.reader?.cancel().catch(() => {})
    await Promise.all([this.reading, this.queue])
    await this.port.close().catch(() => {})
  }
}
