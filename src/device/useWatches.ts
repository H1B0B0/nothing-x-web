import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react"
import { pairingService, watchServices } from "./watchChannels"
import { identifyWatch, batteryLevel, watchIdentity, watchModels, type WatchModel } from "./watchModels"

type Connection = {
  sessionPolicy: { paired: boolean; paused: boolean; refreshBattery?: () => Promise<void> }
  server: BluetoothRemoteGATTServer
  product?: ReturnType<typeof identifyWatch>
  cleanup?: () => void
  live?: boolean
  busy?: boolean
  level?: number
}

// Chrome matches advertised names case-sensitively. A service is another discovery
// hint, never a model identifier. Some watches advertise neither while connected.
const prefixes = [
  "CMF Watch",
  "CMF by Nothing",
  "CMF-Watch",
  "CMF_Watch",
  "CMFWatch",
  "Watch Pro",
  "Watch 2 Pro",
  "Watch 3 Pro",
  "Watch-Pro",
  "Watch_Pro",
  "WatchPro",
  ...watchModels.flatMap(({ id, code }) => [id, code]),
]
const names = new Set(prefixes.flatMap((name) => [name, name.toLowerCase(), name.toUpperCase()]))
const filters = [
  ...Array.from(names, (namePrefix) => ({ namePrefix })),
  ...[...watchServices, 0xefe7].map((service) => ({ services: [service] })),
]
// Nothing's company ID and the service UUIDs can also match unrelated devices.
// Always confirm the model in readWatch before using a watch-specific service.
const discoveryFilters = [...filters, { manufacturerData: [{ companyIdentifier: 0x0ccb }] }]
const optionalServices = [0x180f, 0x180a, 0x180d, ...watchServices, pairingService]

async function requestWatch(signal: AbortSignal, all: boolean) {
  if (all) return navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices })
  try {
    return await navigator.bluetooth.requestDevice({ filters: discoveryFilters, optionalServices })
  } catch (error) {
    // Older engines treat a manufacturer-only filter as empty. A cancelled
    // chooser or permission refusal must never open another prompt.
    if (!(
      error instanceof TypeError ||
      (error instanceof DOMException && error.name === "NotSupportedError")
    ))
      throw error
    signal.throwIfAborted()
    return navigator.bluetooth.requestDevice({ filters, optionalServices })
  }
}

async function service(server: BluetoothRemoteGATTServer, id: number) {
  try {
    return await server.getPrimaryService(id)
  } catch {
    return undefined
  }
}
async function textField(info: BluetoothRemoteGATTService | undefined, id: number) {
  try {
    const data = await (await info?.getCharacteristic(id))?.readValue()
    if (!data || data.byteLength > 80) return ""
    return new TextDecoder()
      .decode(data)
      .replace(/[^a-zA-Z0-9 ._()-]/g, "")
      .trim()
  } catch {
    return ""
  }
}

async function readWatch(
  source: BluetoothDevice,
  connection: Connection,
  onLevel: (level: number) => void,
  target?: WatchModel,
) {
  const { server } = connection
  const info = await service(server, 0x180a)
  const name = source.name || "Montre CMF"
  // Verify a selection before subscribing to notifications or accessing any other services.
  const product = connection.product ?? identifyWatch(name, await textField(info, 0x2a24))
  if (!product.model) throw Error("unrecognized")
  if (target && product.model.id !== target.id) throw Error("model")
  connection.product = product
  const battery = await service(server, 0x180f)
  try {
    const field = await battery?.getCharacteristic(0x2a19)
    if (field) {
      if (!connection.cleanup && (field.properties?.notify || field.properties?.indicate)) {
        const update = () => {
          const value = batteryLevel(field.value ?? undefined)
          if (value !== undefined) {
            connection.level = value
            onLevel(value)
          }
        }
        field.addEventListener("characteristicvaluechanged", update)
        connection.cleanup = () => field.removeEventListener("characteristicvaluechanged", update)
        try {
          await field.startNotifications()
          connection.live = true
        } catch {
          connection.cleanup()
          connection.cleanup = undefined
        }
      }
      if (field.properties?.read !== false) connection.level = batteryLevel(await field.readValue())
    }
  } catch {
    if (!connection.live) connection.level = undefined
  }
  const firmware = await textField(info, 0x2a26)
  const hardware = await textField(info, 0x2a27)
  const software = await textField(info, 0x2a28)
  // List only services already exposed to this site, never sensor values.
  // Some browser stacks only implement individual service discovery.
  const services = await server.getPrimaryServices?.().catch(() => undefined)
  const shared = (code: string) =>
    services?.some((s) => s.uuid === "0000" + code + "-0000-1000-8000-00805f9b34fb")
  const vendor = shared("fff0") || !!(await service(server, 0xfff0))
  return {
    source,
    server,
    sessionPolicy: connection.sessionPolicy,
    name,
    ...product,
    level: connection.level,
    live: !!connection.live,
    firmware,
    hardware,
    software,
    vendor,
    pulseService: shared("180d"),
  }
}
export type WatchInfo = Awaited<ReturnType<typeof readWatch>>

// These hints are consumed once on reload. Never persist names, health data or owner keys.
const savedWatches = "nxw.watches"
const activeWatch = "nxw.activeWatch"

function reconnectEnabled() {
  return localStorage.getItem("reconnect") !== "off"
}
function canRestore() {
  return typeof navigator.bluetooth?.getDevices === "function" && reconnectEnabled()
}

// The live page already holds the exact BluetoothDevice grant. Reuse it even
// on Chrome builds without getDevices(), never by name or via another picker.
function recoverLink(retry: (signal: AbortSignal) => Promise<void>) {
  const controller = new AbortController()
  const { signal } = controller
  const delays = [500, 1500, 3500]
  let timer: number
  let attempt: AbortController | undefined
  function schedule() {
    clearTimeout(timer)
    if (signal.aborted || document.hidden) {
      attempt?.abort()
      return
    }
    if (!reconnectEnabled()) return controller.abort()
    if (attempt) return
    if (!delays.length) return controller.abort()
    timer = window.setTimeout(run, delays[0])
  }
  async function run() {
    if (signal.aborted || document.hidden || !reconnectEnabled()) return schedule()
    delays.shift()
    attempt = new AbortController()
    const deadline = window.setTimeout(() => controller.abort(), 12000)
    try {
      await retry(attempt.signal)
      controller.abort()
    } catch {
      // A late GATT result is discarded by connect() after cancellation.
    } finally {
      clearTimeout(deadline)
      attempt = undefined
      schedule()
    }
  }
  signal.addEventListener("abort", schedule, { once: true })
  document.addEventListener("visibilitychange", schedule, { signal })
  window.addEventListener(
    "storage",
    (event) => {
      if (event.key === "reconnect" && !reconnectEnabled()) controller.abort()
    },
    { signal },
  )
  schedule()
  return controller
}

export function useWatches() {
  const [list, setList] = useState<WatchInfo[]>([])
  const [selected, setSelected] = useState<BluetoothDevice | null>(null)
  const restoring = useRef<AbortController | null>(null)
  const recovery = useRef<AbortController | null>(null)
  const audioSelected = useRef(false)
  const select = useCallback((source: BluetoothDevice | null) => {
    recovery.current?.abort()
    if (!source) audioSelected.current = true
    setSelected(source)
  }, [])
  const connections = useRef(new Map<BluetoothDevice, Connection>())
  const active = list.find((item) => item.source === selected)
  const drop = useCallback((source: BluetoothDevice) => {
    const connection = connections.current.get(source)
    if (!connection) return
    connections.current.delete(source)
    connection.cleanup?.()
    source.removeEventListener?.("gattserverdisconnected", lost)
    setList((all) => all.filter((item) => item.source !== source))
    setSelected((current) => (current === source ? null : current))
    if (connection.server.connected !== false) connection.server.disconnect()
  }, [])
  const remove = useCallback(
    (source: BluetoothDevice) => {
      recovery.current?.abort()
      drop(source)
    },
    [drop],
  )
  const onLoss = useEffectEvent((source: BluetoothDevice) => {
    const policy = connections.current.get(source)?.sessionPolicy
    drop(source)
    if (source !== selected || !policy?.paired || policy.paused || !reconnectEnabled()) return
    const model = active?.model
    if (model?.id !== "D398") return
    recovery.current?.abort()
    recovery.current = recoverLink((signal) => connect(source, signal, model, "retry"))
  })
  const lost = useCallback((event: Event) => onLoss(event.target as BluetoothDevice), [])
  const remember = useEffectEvent(() => {
    try {
      sessionStorage.removeItem(savedWatches)
      sessionStorage.removeItem(activeWatch)
      if (!canRestore()) return
      const connected = list.flatMap(({ source, model }) =>
        source.id && model && connections.current.has(source) ? [[source.id, model.id]] : [],
      )
      if (!connected.length) return
      sessionStorage.setItem(savedWatches, JSON.stringify(connected))
      if (active && connected.some(([id]) => id === active.source.id))
        sessionStorage.setItem(activeWatch, active.source.id)
    } catch {
      // Storage restrictions must never prevent closing the Bluetooth connections.
    }
  })

  async function restore(signal: AbortSignal) {
    const raw = sessionStorage.getItem(savedWatches)
    const previous = sessionStorage.getItem(activeWatch)
    sessionStorage.removeItem(savedWatches)
    sessionStorage.removeItem(activeWatch)
    const navigation = performance.getEntriesByType("navigation")[0] as
      PerformanceNavigationTiming | undefined
    if (!raw || navigation?.type !== "reload" || !canRestore()) return
    const saved = new Map<string, string>(JSON.parse(raw))
    const granted = await navigator.bluetooth.getDevices()
    if (signal.aborted || !canRestore()) return
    // A name alone is never permission to reconnect, even for a single authorized watch.
    await Promise.allSettled(
      [...saved].map(async ([id, code]) => {
        const matches = granted.filter((item) => item.id === id)
        const model = watchModels.find((item) => item.id === code)
        if (!id || matches.length !== 1 || !model) return
        const source = matches[0]
        const known = watchIdentity(source.name ?? "")
        if (known && known.model !== model) return
        await connect(source, signal, model, previous === id)
      }),
    )
  }
  useEffect(() => {
    const controller = new AbortController()
    restoring.current = controller
    const timer = window.setTimeout(() => controller.abort(), 12000)
    void restore(controller.signal)
      .catch(() => {})
      .finally(() => {
        clearTimeout(timer)
        restoring.current = null
      })
    function clear() {
      recovery.current?.abort()
      controller.abort()
      clearTimeout(timer)
      for (const source of connections.current.keys()) remove(source)
    }
    function onHide() {
      remember()
      clear()
    }
    window.addEventListener("pagehide", onHide)
    return () => {
      window.removeEventListener("pagehide", onHide)
      clear()
    }
  }, [])

  async function refresh(source: BluetoothDevice, target?: WatchModel) {
    const connection = connections.current.get(source)
    if (!connection || connection.busy) return
    connection.busy = true
    try {
      const current = () => connections.current.get(source) === connection
      const data = await readWatch(
        source,
        connection,
        (level) => {
          if (current())
            setList((all) => all.map((item) => (item.source === source ? { ...item, level } : item)))
        },
        target,
      )
      if (!current()) {
        connection.cleanup?.()
        return
      }
      setList((all) =>
        all.some((item) => item.source === source)
          ? all.map((item) => (item.source === source ? data : item))
          : [...all, data],
      )
      await connection.sessionPolicy.refreshBattery?.()
      return data
    } finally {
      connection.busy = false
    }
  }

  async function add(
    signal: AbortSignal,
    target?: WatchModel,
    choice?: BluetoothDevice | "all",
    onSelected?: () => void,
  ) {
    recovery.current?.abort()
    restoring.current?.abort()
    const source = choice && choice !== "all" ? choice : await requestWatch(signal, choice === "all")
    signal.throwIfAborted()
    onSelected?.()
    const previous = list.find((item) => item.source.id === source.id)
    if (previous) {
      if (target && previous.model?.id !== target.id) throw Error("model")
      return select(previous.source)
    }
    await connect(source, signal, target)
  }
  async function connect(
    source: BluetoothDevice,
    signal: AbortSignal,
    target?: WatchModel,
    restoreSelection?: boolean | "retry",
  ) {
    const automatic = restoreSelection !== undefined
    const server = await source.gatt?.connect()
    if (!server) throw Error()
    if (signal.aborted || (automatic && !reconnectEnabled())) {
      if (!connections.current.has(source)) server.disconnect()
      signal.throwIfAborted()
      return
    }
    const connection = { server, sessionPolicy: { paired: false, paused: false } }
    connections.current.set(source, connection)
    source.addEventListener?.("gattserverdisconnected", lost)
    const cancel = () => drop(source)
    signal.addEventListener("abort", cancel, { once: true })
    try {
      const data = await refresh(source, target)
      if (!data || connections.current.get(source) !== connection || server.connected === false)
        throw Error()
      if (automatic && !reconnectEnabled()) throw Error()
      if (restoreSelection === "retry") setSelected(source)
      else if (!automatic || (restoreSelection && !audioSelected.current)) select(source)
    } catch (error) {
      if (connections.current.get(source) === connection) drop(source)
      throw error
    } finally {
      signal.removeEventListener("abort", cancel)
    }
  }
  return { list, active, select, add, remove, refresh }
}
export type Watches = ReturnType<typeof useWatches>
