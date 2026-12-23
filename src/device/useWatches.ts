import { useCallback, useEffect, useRef, useState } from "react"
import { watchServices } from "./watchChannels"
import { identifyWatch, batteryLevel, type WatchModel } from "./watchModels"

type Connection = {
  server: BluetoothRemoteGATTServer
  cleanup?: () => void
  live?: boolean
  busy?: boolean
  level?: number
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
) {
  const { server } = connection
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
  const info = await service(server, 0x180a)
  const modelNumber = await textField(info, 0x2a24)
  const firmware = await textField(info, 0x2a26)
  const hardware = await textField(info, 0x2a27)
  const software = await textField(info, 0x2a28)
  const name = source.name || "Montre CMF"
  const product = identifyWatch(name, modelNumber)
  // Discover the vendor channel without opening a proprietary pairing session.
  const vendor = !!(await service(server, 0xfff0))
  return {
    source,
    server,
    name,
    ...product,
    level: connection.level,
    live: !!connection.live,
    firmware,
    hardware,
    software,
    vendor,
  }
}
export type WatchInfo = Awaited<ReturnType<typeof readWatch>>

export function useWatches() {
  const [list, setList] = useState<WatchInfo[]>([])
  const [selected, select] = useState<BluetoothDevice | null>(null)
  const connections = useRef(new Map<BluetoothDevice, Connection>())
  const active = list.find((item) => item.source === selected)
  const remove = useCallback((source: BluetoothDevice) => {
    const connection = connections.current.get(source)
    if (!connection) return
    connections.current.delete(source)
    connection.cleanup?.()
    source.removeEventListener?.("gattserverdisconnected", lost)
    setList((all) => all.filter((item) => item.source !== source))
    select((current) => (current === source ? null : current))
    if (connection.server.connected !== false) connection.server.disconnect()
  }, [])
  const lost = useCallback((event: Event) => remove(event.target as BluetoothDevice), [remove])
  useEffect(() => {
    function clear() {
      for (const source of connections.current.keys()) remove(source)
    }
    window.addEventListener("pagehide", clear)
    return () => {
      window.removeEventListener("pagehide", clear)
      clear()
    }
  }, [])

  async function refresh(source: BluetoothDevice, target?: WatchModel) {
    const connection = connections.current.get(source)
    if (!connection || connection.busy) return
    connection.busy = true
    try {
      const current = () => connections.current.get(source) === connection
      const data = await readWatch(source, connection, (level) => {
        if (current())
          setList((all) => all.map((item) => (item.source === source ? { ...item, level } : item)))
      })
      if (!current()) {
        connection.cleanup?.()
        return
      }
      if (target && data.model?.id !== target.id) throw Error("model")
      setList((all) =>
        all.some((item) => item.source === source)
          ? all.map((item) => (item.source === source ? data : item))
          : [...all, data],
      )
      return data
    } finally {
      connection.busy = false
    }
  }

  async function add(signal: AbortSignal, target?: WatchModel, known?: BluetoothDevice) {
    const prefixes = [
      "CMF Watch",
      "CMF WATCH",
      "CMF by Nothing",
      "Watch Pro",
      "Watch 3 Pro",
      "WATCH PRO",
      "WATCH 3 PRO",
      "D395",
      "D398",
      "D399",
    ]
    const source =
      known ??
      (await navigator.bluetooth.requestDevice({
        filters: prefixes.map((namePrefix) => ({ namePrefix })),
        optionalServices: [0x180f, 0x180a, 0x180d, ...watchServices],
      }))
    signal.throwIfAborted()
    const previous = list.find((item) => item.source.id === source.id)
    if (previous) {
      if (target && previous.model?.id !== target.id) throw Error("model")
      return select(previous.source)
    }
    const server = await source.gatt?.connect()
    if (!server) throw Error()
    if (signal.aborted) {
      server.disconnect()
      signal.throwIfAborted()
    }
    connections.current.set(source, { server })
    source.addEventListener?.("gattserverdisconnected", lost)
    const cancel = () => remove(source)
    signal.addEventListener("abort", cancel, { once: true })
    try {
      const data = await refresh(source, target)
      if (!data || !connections.current.has(source)) throw Error()
      select(source)
    } catch (error) {
      remove(source)
      throw error
    } finally {
      signal.removeEventListener("abort", cancel)
    }
  }
  return { list, active, select, add, remove, refresh }
}
export type Watches = ReturnType<typeof useWatches>
