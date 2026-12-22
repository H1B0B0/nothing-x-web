import { useCallback, useEffect, useRef, useState } from "react"

export type WatchInfo = {
  source: BluetoothDevice
  name: string
  level?: number
  firmware: string
}

async function readInfo(server: BluetoothRemoteGATTServer, serviceId: number, field: number) {
  try {
    const service = await server.getPrimaryService(serviceId)
    const characteristic = await service.getCharacteristic(field)
    return await characteristic.readValue()
  } catch {
    return undefined
  }
}

async function readWatch(
  source: BluetoothDevice,
  server: BluetoothRemoteGATTServer,
): Promise<WatchInfo> {
  const battery = await readInfo(server, 0x180f, 0x2a19)
  const level = battery?.byteLength === 1 ? battery.getUint8(0) : undefined
  const version = await readInfo(server, 0x180a, 0x2a26)
  const firmware = version
    ? new TextDecoder()
        .decode(version)
        .replace(/[^a-zA-Z0-9._-]/g, "")
        .slice(0, 40)
    : ""
  return {
    source,
    name: source.name || "Montre CMF",
    level: level !== undefined && level <= 100 ? level : undefined,
    firmware,
  }
}

export function useWatches() {
  const [list, setList] = useState<WatchInfo[]>([])
  const [selected, select] = useState<BluetoothDevice | null>(null)
  const connections = useRef(new Map<BluetoothDevice, BluetoothRemoteGATTServer>())
  const active = list.find((item) => item.source === selected)

  const remove = useCallback((source: BluetoothDevice) => {
    const server = connections.current.get(source)
    if (!server) return
    connections.current.delete(source)
    source.removeEventListener?.("gattserverdisconnected", lost)
    setList((all) => all.filter((item) => item.source !== source))
    select((current) => (current === source ? null : current))
    if (server.connected !== false) server.disconnect()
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

  async function add(signal: AbortSignal) {
    const source = await navigator.bluetooth.requestDevice({
      filters: [
        "CMF Watch",
        "CMF WATCH",
        "CMF by Nothing",
        "Watch Pro",
        "Watch 3 Pro",
        "WATCH PRO",
        "WATCH 3 PRO",
      ].map((namePrefix) => ({ namePrefix })),
      optionalServices: [0x180f, 0x180a],
    })
    signal.throwIfAborted()
    const previous = list.find((item) => item.source.id === source.id)
    if (previous) return select(previous.source)
    const server = await source.gatt?.connect()
    if (!server) throw Error()
    if (signal.aborted) {
      server.disconnect()
      signal.throwIfAborted()
    }
    connections.current.set(source, server)
    source.addEventListener?.("gattserverdisconnected", lost)
    const cancel = () => remove(source)
    signal.addEventListener("abort", cancel, { once: true })
    try {
      const data = await readWatch(source, server)
      if (!connections.current.has(source)) throw Error()
      setList((all) => [...all, data])
      select(source)
    } finally {
      signal.removeEventListener("abort", cancel)
    }
  }

  async function refresh(source: BluetoothDevice) {
    const server = connections.current.get(source)
    if (!server) return
    const data = await readWatch(source, server)
    if (connections.current.get(source) === server)
      setList((all) => all.map((item) => (item.source === source ? data : item)))
  }
  return { list, active, select, add, remove, refresh }
}
export type Watches = ReturnType<typeof useWatches>
