import { useEffect, useRef, useState } from "react"
import type { Model } from "./models"
import { reportedProduct, type variant } from "./variants"
import type { State } from "./settings"
import type { Session, Timings, Preview } from "./session"

export type Product = ReturnType<typeof variant>
export type AudioDevice = {
  id: number
  model: Model
  product: Product
  session: Session
  state: State
  pending: Preview
  timings: Timings
}

// Each port owns a session and a command queue. Switching views only changes
// the selection, so background responses stay attached to their own device.
export function useSessions() {
  const ports = useRef(new Map<SerialPort, Session>())
  const [list, setList] = useState<AudioDevice[]>([])
  const [selected, select] = useState<Session | null>(null)
  const active = list.find((device) => device.session === selected) ?? list[0]

  function add(port: SerialPort, device: AudioDevice) {
    ports.current.set(port, device.session)
    setList((all) => [...all, device])
    select(device.session)
  }

  function update(session: Session, state: State, pending: AudioDevice["pending"], timings: Timings) {
    setList((all) =>
      all.map((device) =>
        device.session === session
          ? {
              ...device,
              state,
              pending,
              timings,
              product:
                device.product ?? reportedProduct(device.model, state.reportedModel, state.colorId),
            }
          : device,
      ),
    )
  }
  function remove(session: Session) {
    for (const [port, link] of ports.current) {
      if (link === session) ports.current.delete(port)
    }
    void session.close()
    setList((all) => all.filter((device) => device.session !== session))
  }
  useEffect(() => {
    function clear() {
      for (const session of ports.current.values()) void session.close()
      ports.current.clear()
      setList([])
      select(null)
    }
    window.addEventListener("pagehide", clear)
    return () => {
      window.removeEventListener("pagehide", clear)
      clear()
    }
  }, [])
  return {
    list,
    active,
    select,
    add,
    update,
    remove,
    find: (port: SerialPort) => ports.current.get(port),
  }
}
