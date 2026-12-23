import type { Bytes } from "./frames.ts"
import type { WatchModel } from "../watchModels.ts"
import { Channel, vendor } from "./channel.ts"
import { History } from "./history.ts"
import {
  sports,
  promote,
  installed,
  alarms,
  changeAlarm,
  changeReminder,
  clock,
  goals,
  reminder,
  testNotification,
} from "./records.ts"

const bytes = Uint8Array.of.bind(Uint8Array)
const equal = (a: Bytes, b: Bytes) => a.length === b.length && a.every((n, i) => n === b[i])
const invalid = "Réponse absente ou inconnue. Vérifiez la montre."
export type Setting = "sports" | "wake" | "calls" | "alarm" | "water" | "standing"
const ids = { sports: 0xdc, wake: 0x62, alarm: 0x63, water: 0x61, standing: 0x60 }
export type Option = "hours" | "distance" | "temperature" | "pulse" | "oxygen" | "stress"
export type Battery = { level: number; charging: boolean }

export class Session {
  private channel: Channel
  private model: WatchModel["id"]
  private ready = false
  private clockSent = false
  private cancelHistory?: () => void
  constructor(
    server: BluetoothRemoteGATTServer,
    model: WatchModel["id"],
    onEnd: (message: string) => void,
  ) {
    this.model = model
    this.channel = new Channel(server, (msg) => {
      this.close()
      onEnd(msg)
    })
  }
  async open(owner: Bytes) {
    await this.channel.open(owner)
    return this.battery()
  }
  async battery() {
    const data = await this.channel.request(0x5c, 1, 1)
    if (!data) return
    if (data.length !== 2 || data[0] > 100 || data[1] > 1) throw Error(invalid)
    this.ready = true
    return { level: data[0], charging: !!data[1] }
  }
  async syncClock(observed: string, started: Date, confirmed: boolean) {
    if (this.ready || this.clockSent) throw Error("Mise à l’heure indisponible.")
    const body = clock(observed, started, confirmed, new Date())
    this.clockSent = true
    await this.channel.request(vendor, 0x8004, 0x0004, body, 1500)
    return this.battery()
  }
  private check() {
    if (!this.ready) throw Error("Données de la montre indisponibles.")
  }
  private async send(id: number, body: Bytes, cmd = 1) {
    this.check()
    const reply = await this.channel.request(id, cmd, id === vendor ? cmd + 0x1000 : 3, body)
    if (!reply) throw Error("Aucune confirmation. Vérifiez la montre avant de réessayer.")
    if (reply.length && !equal(reply, bytes(0))) throw Error(invalid)
    return "Accusé de réception reçu. Vérifiez le résultat sur la montre."
  }
  async read(setting: Setting) {
    this.check()
    const data =
      setting === "calls"
        ? await this.channel.request(vendor, 0x9066, 0xa066, bytes(0))
        : await this.channel.request(ids[setting], 2, 1)
    if (!data) throw Error(invalid)
    if (setting === "sports") sports(data)
    else if (setting === "alarm") alarms(data)
    else if (setting === "water" || setting === "standing") reminder(data)
    else if (
      setting === "calls"
        ? data.length !== 2 || data[0] !== 1 || data[1] > 1
        : data.length !== 1 || data[0] > 1
    )
      throw Error(invalid)
    return data
  }
  async change(setting: Setting, previous: Bytes, enabled: boolean, value = "", index = 0) {
    const current = await this.read(setting)
    if (!equal(previous, current))
      throw Error("La montre a changé. Relisez le réglage avant de le modifier.")
    const next =
      setting === "sports"
        ? promote(current, index)
        : setting === "alarm"
          ? changeAlarm(current, index, value, enabled)
          : setting === "water" || setting === "standing"
            ? changeReminder(current, Number(value), enabled)
            : setting === "calls"
              ? bytes(1, +enabled)
              : bytes(+enabled)
    if (!equal(current, next)) {
      if (setting === "calls") await this.send(vendor, next, 0x9066)
      else await this.send(ids[setting], next)
      if (!equal(next, await this.read(setting)))
        throw Error("Valeur relue différente. Vérifiez le réglage sur la montre.")
    }
    return next
  }
  configure(option: Option, second: boolean) {
    const value = Number(second)
    switch (option) {
      case "hours":
        return this.send(0x5f, bytes(value))
      case "distance":
        return this.send(vendor, bytes(1, value), 0x9067)
      case "temperature":
        return this.send(vendor, bytes(1, value), 0x9068)
      case "pulse":
      case "oxygen":
      case "stress":
        return this.send(0x9b, bytes({ pulse: 1, oxygen: 2, stress: 4 }[option], value))
    }
  }
  async faces() {
    this.check()
    if (this.model !== "D398") throw Error(invalid)
    const result = await this.channel.request(vendor, 0x9055, 0xa055, bytes(0))
    if (!result) throw Error(invalid)
    return installed(result)
  }
  find() {
    return this.send(0x5d, this.model === "D395" ? bytes() : bytes(1))
  }
  notify() {
    if (this.model === "D399") throw Error("Format de notification indisponible.")
    return this.send(0x65, testNotification(Date.now()))
  }
  targets(steps: number, metres: number, kcal: number) {
    return this.send(0x5e, goals(steps, metres, kcal))
  }
  listenPlayer(action?: (command: number) => void) {
    this.check()
    this.channel.onEvent = action
      ? (packet) => {
          if (packet.family === vendor && packet.command === 0xa05d && packet.body.length === 2)
            action(packet.body[0] + 256 * packet.body[1])
        }
      : undefined
  }
  async player(state: 0 | 1 | 2, volume: number, index: number) {
    this.check()
    const body = new Uint8Array(131)
    body.set([state, Math.round(Math.max(0, Math.min(1, volume)) * 100), 100])
    if (state) body.set(new TextEncoder().encode("Piste " + (index + 1)), 3)
    const result = await this.channel.request(vendor, 0x905c, 0xa05c, body, 2500)
    if (!result) throw Error("La montre ne répond pas au lecteur.")
  }
  async history(update: (count: number) => void) {
    this.check()
    const first = await this.channel.request(vendor, 0x8005, 5)
    if (first?.[0] !== 1) throw Error(invalid)
    const data = new History()
    let finish!: (ok: boolean) => void
    const done = new Promise<boolean>((resolve) => {
      finish = resolve
    })
    const timer = setTimeout(() => finish(false), 210000)
    this.cancelHistory = () => finish(false)
    this.channel.onEvent = (packet) => {
      if (packet.family === vendor && packet.command === 5 && packet.body[0] === 2) finish(true)
      else {
        data.add(packet, this.model)
        update(data.count)
      }
    }
    try {
      const second = await this.channel.request(vendor, 0x9057, 0xa057)
      if (!second || second.length !== 8) throw Error(invalid)
      if (!(await done)) throw Error("Transfert interrompu. Aucune synthèse calculée.")
      return { rows: data.rows, count: data.count, skipped: data.skipped }
    } catch (error) {
      this.channel.close("Transfert interrompu. Session fermée pour éviter de mélanger les mesures.")
      throw error
    } finally {
      clearTimeout(timer)
      this.cancelHistory = undefined
      this.channel.onEvent = undefined
    }
  }
  close() {
    this.ready = false
    this.cancelHistory?.()
    this.channel.close()
  }
}
