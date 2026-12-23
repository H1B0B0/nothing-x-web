import { buttons } from "./quickActions.ts"
import { commands, validateSection, changed, type Section, type Edit } from "./planner.ts"
import {
  heartInterval,
  pulseMinutes,
  pulseUpdate,
  vitality,
  workoutSnapshot,
  type WorkoutSnapshot,
} from "./measurements.ts"
import { weather, type Forecast } from "./weather.ts"
import type { Bytes } from "./frames.ts"
import type { WatchModel } from "../watchModels.ts"
import { pairD398 } from "./pairing.ts"
import { hasPairing, preparePairStore, savePairing } from "./pairStore.ts"
import { Channel, vendor } from "./channel.ts"
import {
  contacts,
  editContact,
  quickReplies,
  editReply,
  profile,
  message,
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
  reminderV2,
  testNotification,
} from "./records.ts"

const sensors = { pulse: 1, oxygen: 2, stress: 4 } as const
const bytes = Uint8Array.of.bind(Uint8Array)
const equal = (a: Bytes, b: Bytes) => a.length === b.length && a.every((n, i) => n === b[i])
const invalid = "Réponse absente ou inconnue. Vérifiez la montre."
export type Setting = "dnd" | "sports" | "wake" | "calls" | "alarm" | "water" | "standing"
const ids = { dnd: 0x99, sports: 0xdc, wake: 0x62, alarm: 0x63, water: 0x61, standing: 0x60 }
export type Sensor = keyof typeof sensors
export type Option = "hours" | "distance" | "temperature"
export type Battery = { level: number; charging: boolean }

export class Session {
  private channel: Channel
  private pairing = new AbortController()
  private server: BluetoothRemoteGATTServer
  private model: WatchModel["id"]
  private ready = false
  private messageTest: "idle" | "sent" | "visible" = "idle"
  private clockSent = false
  private authenticated = false
  private waiting = false
  private report?: Battery
  private firmwareSeen = false
  private cancelHistory?: () => void
  get timeSent() {
    return this.clockSent
  }
  get hasFirmwareReply() {
    return this.firmwareSeen
  }
  constructor(
    server: BluetoothRemoteGATTServer,
    model: WatchModel["id"],
    onEnd: (message: string) => void,
    onLateBattery?: (battery: Battery) => void,
  ) {
    this.model = model
    this.server = server
    this.channel = new Channel(server, (msg) => {
      this.close()
      onEnd(msg)
    })
    if (model === "D398") {
      this.channel.onSetup = ({ family, command, body }) => {
        if (family === vendor && command === 6 && body.length) this.firmwareSeen = true
        if (family !== 0x5c || command !== 1 || this.ready) return
        const power = this.parseBattery(body)
        if (!power) return
        // Cache during setup. Only publish once authentication and storage have finished.
        if (this.waiting && onLateBattery) onLateBattery(this.acceptBattery(power))
        else this.report = power
      }
    }
  }
  async pair(id: string, progress: (message: string) => void, saved: () => void) {
    if (this.model !== "D398" || !id || !this.server.connected) throw Error("Jumelage indisponible.")
    const { signal } = this.pairing
    let alreadyPaired: boolean
    try {
      await preparePairStore()
      alreadyPaired = await hasPairing(id)
    } catch {
      throw Error("Stockage local indisponible. Autorisez les données du site avant le jumelage.")
    }
    if (alreadyPaired) throw Error("Cette montre est déjà associée à ce navigateur.")
    signal.throwIfAborted()
    const owner = await pairD398(this.server, signal, progress)
    try {
      signal.throwIfAborted()
      progress("Ouverture de la session sécurisée…")
      // Channel.open consumes and clears its input. Persist only after the watch confirms.
      await this.channel.open(owner.slice())
      signal.throwIfAborted()
      try {
        await savePairing(id, owner)
      } catch {
        throw Error(
          "Jumelage confirmé, mais impossible de le mémoriser. Vérifiez le stockage du navigateur.",
        )
      }
      // A local transaction can finish while the owner closes the panel.
      // Keep the dashboard in sync, but never start a battery read after cancellation.
      saved()
      signal.throwIfAborted()
    } finally {
      owner.fill(0)
    }
    this.authenticated = true
    return this.readStartup(true)
  }
  async open(owner: Bytes) {
    await this.channel.open(owner)
    this.authenticated = true
    return this.readStartup(true)
  }
  private parseBattery(data: Bytes): Battery | undefined {
    if (data.length !== 2 || data[0] > 100 || data[1] > (this.model === "D399" ? 3 : 1)) return
    return { level: data[0], charging: data[1] === 1 || data[1] === 2 }
  }
  private acceptBattery(power: Battery) {
    this.channel.onSetup = undefined
    this.ready = true
    this.waiting = false
    this.report = undefined
    return power
  }
  async battery() {
    // Operations such as watch face transfer must always read a fresh level.
    const data = await this.channel.request(0x5c, this.model === "D399" ? 2 : 1, 1)
    if (!data) return
    const power = this.parseBattery(data)
    if (!power) {
      if (this.model === "D398" && this.authenticated && !this.ready) return
      throw Error(invalid)
    }
    return this.acceptBattery(power)
  }
  private async firmwareQuery() {
    const data = await this.channel.request(vendor, 0x8006, 6, bytes(), 1200)
    if (data?.length) this.firmwareSeen = true
  }
  async readStartup(probe = false): Promise<Battery | undefined> {
    this.waiting = false
    if (this.report) return this.acceptBattery(this.report)
    const power = await this.battery()
    if (power) return power
    // A version alone does not establish access to private data.
    if (probe && this.model === "D398" && !this.report && !this.firmwareSeen) await this.firmwareQuery()
    if (this.report) return this.acceptBattery(this.report)
    this.waiting = true
  }
  async syncClock(observed: string, started: Date, confirmed: boolean) {
    if (!this.authenticated || this.ready || this.clockSent || !this.waiting)
      throw Error("Mise à l’heure indisponible.")
    const body = clock(observed, started, confirmed, new Date(), this.model)
    this.clockSent = true
    this.waiting = false
    await this.channel.request(vendor, 0x8004, 0x0004, body, 1500)
    if (this.model === "D398" && !this.report) await this.firmwareQuery()
    return this.readStartup()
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
    if (this.model === "D399" && (setting === "water" || setting === "standing")) {
      const cmd = setting === "standing" ? 0x90e0 : 0x90e1
      const result = await this.channel.request(vendor, cmd, cmd + 0x1000, bytes(0))
      if (!result) throw Error(invalid)
      reminderV2(result)
      return result
    }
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
    if (this.model === "D399" && (setting === "water" || setting === "standing"))
      throw Error("Sur cette montre, les rappels sont en lecture seule.")
    const current = await this.read(setting)
    if (!equal(previous, current))
      throw Error("La montre a changé. Relisez le réglage avant de le modifier.")
    const next =
      setting === "sports"
        ? promote(current, index)
        : setting === "alarm"
          ? changeAlarm(current, index, value, enabled, fields?.get("label")?.toString(), {
              model: this.model,
              repeat: fields?.get("repeat")?.toString(),
              operation: fields?.get("operation")?.toString(),
            })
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
  async planner(section: Section) {
    this.check()
    if (this.model === "D395") throw Error(invalid)
    const assignment = section === "crown" || section === "rotate" || section === "shake"
    if ((section === "quick" || section === "quiet" || assignment) && this.model !== "D399")
      throw Error(invalid)
    const cmd = commands[section]
    const b = await this.channel.request(
      vendor,
      cmd,
      cmd + 0x1000,
      assignment ? bytes(0, buttons[section]) : bytes(0),
    )
    if (!b) throw Error(invalid)
    validateSection(section, b)
    return b
  }
  async editPlanner(previous: Bytes, edit: Edit) {
    if (edit.kind === "screens" && this.model !== "D398") throw Error(invalid)
    const next = changed(previous, edit)
    if (!equal(previous, await this.planner(edit.kind)))
      throw Error("La montre a changé. Relisez avant de modifier.")
    if (equal(previous, next)) return previous
    const cmd = commands[edit.kind]
    const ack = await this.channel.request(vendor, cmd, cmd + 0x1000, next)
    if (!ack || (ack.length && !equal(ack, bytes(0)) && !equal(ack, next))) throw Error(invalid)
    const actual = await this.planner(edit.kind)
    if (!equal(next, actual)) throw Error("Valeur relue différente. Vérifiez le réglage sur la montre.")
    return actual
  }
  health(height: number, weight: number, age: number, sex: number) {
    return this.send(0x95, profile(height, weight, age, sex))
  }
  sendMessage(title: string, text: string) {
    if (this.model === "D399" && this.messageTest !== "visible")
      throw Error("Testez la notification sur cette montre.")
    return this.send(0x65, message(title, text, Date.now()))
  }
  async sendWeather(city: string, data: Forecast) {
    this.check()
    const result = await this.channel.request(
      vendor,
      0x906b,
      0xa06b,
      weather(this.model, city, data, Date.now()),
      3000,
    )
    if (!result) return "Météo envoyée sans confirmation. Vérifiez la montre."
    if (result.length && !equal(result, bytes(0))) throw Error(invalid)
    return "Accusé de réception reçu. Vérifiez la météo sur la montre."
  }
  async screenResolution() {
    this.check()
    if (this.model !== "D399") throw Error(invalid)
    const data = await this.channel.request(vendor, 0x907f, 0xa07f, bytes(0))
    if (data?.length !== 12) throw Error(invalid)
    // D399 1.0.1.77. Only the first pair is presented as the screen size.
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
    const dimensions = Array.from({ length: 6 }, (_, i) => view.getUint16(i * 2, true))
    if (![466, 466, 466, 466, 360, 360].every((n, i) => dimensions[i] === n)) throw Error(invalid)
    return { width: dimensions[0], height: dimensions[1] }
  }
  async faces() {
    this.check()
    if (this.model === "D395") throw Error(invalid)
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
    if (before.ids.includes(0xffffffff))
      throw Error("Un cadran photo est déjà présent. Aucun remplacement automatique.")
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
  get supportsFinder() {
    return this.model === "D395" || this.model === "D398" || this.model === "D399"
  }
  listenFinder(action: (start: boolean) => void) {
    this.check()
    if (!this.supportsFinder || this.channel.onFinder) throw Error(invalid)
    this.channel.onFinder = action
    return () => {
      if (this.channel.onFinder === action) this.channel.onFinder = undefined
    }
  }
  async notify() {
    this.messageTest = "idle"
    const result = await this.send(0x65, testNotification(Date.now()))
    if (this.ready) this.messageTest = "sent"
    return result
  }
  confirmMessageTest(visible: boolean) {
    if (this.ready && this.messageTest === "sent") this.messageTest = visible ? "visible" : "idle"
    return this.messageTest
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
  async monitoring(sensor: keyof typeof sensors) {
    this.check()
    const id = sensors[sensor]
    if (!Number.isInteger(id)) throw Error(invalid)
    const data = await this.channel.request(0x9b, 2, 1, bytes(id))
    if (data?.length !== 2 || data[0] !== id || data[1] > 1) throw Error(invalid)
    return data[1] === 1
  }
  async changeMonitoring(sensor: Sensor, previous: boolean, enabled: boolean) {
    if (typeof enabled !== "boolean" || (await this.monitoring(sensor)) !== previous)
      throw Error("Le réglage a changé sur la montre. Vérifiez-le à nouveau.")
    if (previous === enabled) return
    await this.send(0x9b, bytes(sensors[sensor], Number(enabled)))
    if ((await this.monitoring(sensor)) !== enabled)
      throw Error("Modification non confirmée. Vérifiez le suivi sur votre montre.")
  }
  async advancedSleep() {
    this.check()
    if (this.model !== "D399") throw Error(invalid)
    const data = await this.channel.request(vendor, 0x9096, 0xa096, bytes(0))
    if (data?.length !== 2 || data[0] !== 1 || data[1] > 1) throw Error(invalid)
    return data[1] === 1
  }
  async updateAdvancedSleep(previous: boolean, enabled: boolean) {
    if (typeof enabled !== "boolean" || enabled === previous) throw Error(invalid)
    if ((await this.advancedSleep()) !== previous)
      throw Error("Le réglage a changé. Relisez le suivi du sommeil.")
    const body = bytes(1, Number(enabled))
    const reply = await this.channel.request(vendor, 0x9096, 0xa096, body)
    const error = "Réglage du sommeil non confirmé. Vérifiez la montre."
    if (!reply || !(equal(reply, bytes(1)) || equal(reply, body))) throw Error(error)
    if ((await this.advancedSleep()) !== enabled) throw Error(error)
    return enabled
  }
  async pulseSetting() {
    this.check()
    if (this.model !== "D399") throw Error(invalid)
    const data = await this.channel.request(vendor, 0x908c, 0xa08c, bytes(0, 1))
    if (!data) throw Error(invalid)
    const minutes = heartInterval(data)
    const editable = data.length === 10 && pulseMinutes.some((value) => value === minutes)
    return { minutes, editable }
  }
  async heartInterval() {
    return (await this.pulseSetting()).minutes
  }
  async updateHeartInterval(previous: number, minutes: number) {
    const body = pulseUpdate(minutes)
    if (previous === minutes) throw Error(invalid)
    const before = await this.pulseSetting()
    if (!before.editable || before.minutes !== previous)
      throw Error("Intervalle différent ou en lecture seule. Relisez la montre.")
    const reply = await this.channel.request(vendor, 0x908c, 0xa08c, body)
    const error = "Intervalle non confirmé. Vérifiez la montre."
    if (!reply || !(equal(reply, bytes(1)) || equal(reply, body))) throw Error(error)
    const after = await this.pulseSetting()
    if (!after.editable || after.minutes !== minutes) throw Error(error)
    return after
  }
  async vitality() {
    this.check()
    if (this.model === "D395") throw Error(invalid)
    const data = await this.channel.request(vendor, 0x9079, 0xa079, bytes(0))
    if (!data) throw Error(invalid)
    return vitality(data)
  }
  async workoutSnapshot() {
    this.check()
    if (this.model !== "D398" || this.channel.onWorkout) throw Error(invalid)
    const data = await this.channel.request(vendor, 0x9078, 0xa078, bytes(0))
    if (!data) throw Error("Aucune réponse. Vérifiez qu’une séance liée est en cours.")
    return workoutSnapshot(data)
  }
  listenWorkout(receive: (sample?: WorkoutSnapshot) => void) {
    this.check()
    if (this.model !== "D398" || this.channel.onWorkout) throw Error(invalid)
    const listener: NonNullable<Channel["onWorkout"]> = ({ command, body }) => {
      if (command === 0xa076) {
        // Pause, end, or a new linked activity invalidates the last result.
        if (body.length >= 3) receive()
        return
      }
      let sample
      try {
        sample = workoutSnapshot(body)
      } catch {
        // A malformed report cannot keep the previous pulse on screen.
      }
      receive(sample)
    }
    this.channel.onWorkout = listener
    return () => {
      if (this.channel.onWorkout === listener) this.channel.onWorkout = undefined
    }
  }
  async history(
    update: (count: number, latest?: History["latestPulse"]) => void,
    includeRoutes = false,
  ) {
    // A missing battery is not an authentication failure. Only an explicit
    // history transfer can run in this limited state, never a setting change.
    if (!(this.model === "D398" && this.authenticated && this.waiting)) this.check()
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
        update(data.count, data.latestPulse)
      }
    }
    try {
      // Watch 3 Pro pushes records alongside the first ACK. Subscribe
      // before requesting and use the second handshake only on older models.
      const first = await this.channel.request(vendor, 0x8005, 5)
      if (first?.[0] !== 1) throw Error(invalid)
      if (this.model !== "D399") {
        const second = await this.channel.request(vendor, 0x9057, 0xa057)
        if (!second || second.length !== 8) throw Error(invalid)
      }
      if (!(await done)) throw Error("Transfert interrompu. Aucune synthèse calculée.")
      return {
        rows: data.rows,
        workouts: data.workouts,
        latestPulse: data.latestPulse,
        coachEntries: data.coachEntries,
        count: data.count,
        skipped: data.skipped,
      }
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
    this.pairing.abort()
    this.messageTest = "idle"
    this.ready = false
    this.authenticated = false
    this.report = undefined
    this.waiting = false
    this.cancelHistory?.()
    this.channel.close()
  }
}
