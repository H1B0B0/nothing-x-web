import { vendor, type Channel } from "./channel.ts"
import type { WatchModel } from "../watchModels.ts"
import type { Bytes } from "./frames.ts"
import { History } from "./history.ts"

// One D398 trace associates these eight bytes with a last pulse. Other
// implementations label the last four bytes as flags. Never add this to
// health history or a chart on the strength of the header alone.
export function pulseHint(body: Bytes, now: number) {
  if (body.length !== 8) return
  const view = new DataView(body.buffer, body.byteOffset, body.length)
  const time = view.getUint32(0, true)
  const value = view.getUint32(4, true)
  if (value >= 30 && value <= 240 && time <= now && time >= now - 86400) return { time, value }
}

export class Transfer {
  private history = new History()
  private cancel?: () => void

  clear() {
    this.cancel?.()
    this.history = new History()
  }

  async read(
    channel: Channel,
    model: WatchModel["id"],
    update: (count: number, latest?: History["latestPulse"]) => void,
    includeRoutes: boolean,
  ) {
    if (this.cancel) throw Error("Synchronisation déjà en cours.")
    const data = this.history
    const before = data.count
    const previousSkipped = data.skipped
    data.startTransfer(includeRoutes)
    const packets = new Map<string, number>()
    let unknown = 0
    let header: number | undefined
    let hint: ReturnType<typeof pulseHint>
    let finish!: (ok: boolean) => void
    const done = new Promise<boolean>((resolve) => {
      finish = resolve
    })
    const timer = setTimeout(() => finish(false), 210000)
    let idle: ReturnType<typeof setTimeout> | undefined
    const resetIdle = () => {
      clearTimeout(idle)
      idle = setTimeout(() => finish(false), 20000)
    }
    this.cancel = () => finish(false)
    // Subscribe before TRIGGER_SYNC. The watch can stream the first records
    // before the app even sends its second history request.
    channel.onEvent = (packet) => {
      if (idle !== undefined) resetIdle()
      const { family, command, body } = packet
      if (family === vendor && command === 5 && body[0] === 2) {
        finish(true)
        return
      }
      if (model === "D398" && family === vendor && command === 0xa057) {
        header = body.length
        hint = pulseHint(body, Math.floor(Date.now() / 1000))
        return
      }
      const code = [family, command].map((n) => n.toString(16).padStart(4, "0")).join("/")
      if (packets.size < 24 || packets.has(code)) packets.set(code, (packets.get(code) ?? 0) + 1)
      if (data.add(packet, model) === false) unknown++
      update(data.count - before, data.latestPulse)
    }
    try {
      if (model === "D398") await channel.request(0x5c, 2, null, Uint8Array.of(0))
      const first = await channel.request(vendor, 0x8005, 5)
      if (model === "D398" && first?.[0] === 2) finish(true)
      else {
        if (first?.[0] !== 1) throw Error("Début de transfert non reconnu.")
        if (model === "D398") {
          // A057 is informational. Only the explicit 0005/02 ends the transfer.
          await channel.request(vendor, 0x9057, null)
          resetIdle()
        } else if (model === "D395") {
          const second = await channel.request(vendor, 0x9057, 0xa057)
          if (second?.length !== 8) throw Error("Réponse de la montre non reconnue.")
        }
      }
      if (!(await done)) throw Error("Transfert interrompu. Aucune synthèse calculée.")
      return {
        rows: data.rows,
        workouts: data.workouts,
        latestPulse: data.latestPulse,
        coachEntries: data.coachEntries,
        count: data.count - before,
        total: data.count,
        unknown,
        skipped: data.skipped - previousSkipped,
        packets: [...packets],
        header,
        hint: hint && (!data.latestPulse || data.latestPulse.time < hint.time) ? hint : undefined,
      }
    } catch (error) {
      channel.close(
        "Transfert interrompu. Session fermée pour éviter de mélanger les mesures.",
        "history",
      )
      throw error
    } finally {
      clearTimeout(timer)
      clearTimeout(idle)
      this.cancel = undefined
      channel.onEvent = undefined
      data.startTransfer(false)
    }
  }
}
