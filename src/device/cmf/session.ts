import { weather, type Forecast } from "./weather.ts"
import type { Bytes } from "./frames.ts"
import type { WatchModel } from "../watchModels.ts"
import { Channel, vendor } from "./channel.ts"
import {
  contacts,
  editContact,
  quickReplies,
  editReply,
  profile,
  message,
  widgets,
  type Contact,
} from "./personal.ts"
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
export type Setting = "dnd" | "sports" | "wake" | "calls" | "alarm" | "water" | "standing"
const ids = { dnd: 0x99, sports: 0xdc, wake: 0x62, alarm: 0x63, water: 0x61, standing: 0x60 }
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
  async change(
    setting: Setting,
    previous: Bytes,
    enabled: boolean,
    value = "",
    index = 0,
    fields?: FormData,
  ) {
    const current = await this.read(setting)
    if (!equal(previous, current))
      throw Error("La montre a changé. Relisez le réglage avant de le modifier.")
    const next =
      setting === "sports"
        ? promote(current, index)
        : setting === "alarm"
          ? changeAlarm(current, index, value, enabled, fields?.get("label")?.toString())
          : setting === "water" || setting === "standing"
            ? changeReminder(
                current,
                Number(value),
                enabled,
                fields?.has("from") ? [String(fields.get("from")), String(fields.get("to"))] : undefined,
              )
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
  async list(type: "contacts" | "replies") {
    this.check()
    if (type === "replies" && this.model === "D395") throw Error(invalid)
    const data =
      type === "contacts"
        ? await this.channel.request(0xd5, 2, 1)
        : await this.channel.request(vendor, 0x9073, 0xa073, bytes(0))
    if (!data) throw Error(invalid)
    if (type === "contacts") contacts(data)
    else quickReplies(data)
    return data
  }
  async editList(previous: Bytes, index: number, value: string | Contact | null) {
    const type = typeof value === "string" ? "replies" : "contacts"
    const next =
      typeof value === "string" ? editReply(previous, index, value) : editContact(previous, index, value)
    if (!equal(previous, await this.list(type)))
      throw Error("Liste modifiée sur la montre. Relisez-la avant de continuer.")
    if (equal(previous, next)) return previous
    if (type === "contacts") await this.send(0xd5, next)
    else await this.send(vendor, next, 0x9073)
    if (!equal(next, await this.list(type))) throw Error("Liste relue différente. Vérifiez la montre.")
    return next
  }
  async cards() {
    this.check()
    if (this.model !== "D398") throw Error(invalid)
    const data = await this.channel.request(vendor, 0x906d, 0xa06d, bytes(0))
    if (!data) throw Error(invalid)
    return widgets(data)
  }
  health(height: number, weight: number, age: number, sex: number) {
    return this.send(0x95, profile(height, weight, age, sex))
  }
  sendMessage(title: string, text: string) {
    if (this.model === "D399") throw Error(invalid)
    return this.send(0x65, message(title, text, Date.now()))
  }
  sendWeather(city: string, data: Forecast) {
    return this.send(vendor, weather(this.model, city, data, Date.now()), 0x906b)
  }
  async faces() {
    this.check()
    if (this.model !== "D398") throw Error(invalid)
    const result = await this.channel.request(vendor, 0x9055, 0xa055, bytes(0))
    if (!result) throw Error(invalid)
    return installed(result)
  }
  async installPhoto(
    full: ImageData,
    thumb: ImageData,
    style: number,
    progress: (percent: number) => void,
  ) {
    this.check()
    if (this.model !== "D398") throw Error(invalid)
    const power = await this.battery()
    if (!power || power.level < 30) throw Error("Chargez la montre à 30 % minimum avant l’envoi.")
    const before = await this.faces()
    if (before.ids.length >= before.capacity)
      throw Error("Aucun emplacement libre. Aucun cadran supprimé.")
    await this.channel.photo(full, thumb, style, progress)
    const after = await this.faces()
    const expected = [...before.ids, 0xffffffff].sort()
    if (
      after.capacity !== before.capacity ||
      after.ids.length !== expected.length ||
      after.ids[after.index] !== 0xffffffff ||
      [...after.ids].sort().some((n, i) => n !== expected[i])
    )
      throw Error("Activation du cadran non confirmée. Vérifiez la montre.")
    progress(100)
    return "Cadran photo ajouté. La montre confirme un cadran photo actif."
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
  async history(update: (count: number) => void, includeRoutes = false) {
    this.check()
    const first = await this.channel.request(vendor, 0x8005, 5)
    if (first?.[0] !== 1) throw Error(invalid)
    const data = new History(includeRoutes)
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
      return { rows: data.rows, workouts: data.workouts, count: data.count, skipped: data.skipped }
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
