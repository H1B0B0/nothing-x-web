import { useEffect, useRef, useState } from "react"
import { profile, devices, type Model } from "./models"
import { demo, update, type Change, type State } from "./settings"
import { choosePort, Session } from "./session"
import type { Frame } from "./protocol"

export function useDevice() {
  const saved = localStorage.getItem("model") ?? ""
  const [model, setModel] = useState<Model>(Object.hasOwn(devices, saved) ? (saved as Model) : "B173")
  const [state, setState] = useState<State>(() => demo(model))
  const [status, setStatus] = useState<"demo" | "connecting" | "live">("demo")
  const [notice, warn] = useState("")
  const session = useRef<Session | null>(null)
  const events = useRef<(frame: Frame) => void>(() => {})
  useEffect(
    () => () => {
      void session.current?.close()
    },
    [],
  )
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => warn(""), 6000)
    return () => clearTimeout(id)
  }, [notice])
  function select(m: Model) {
    if (status !== "demo") return
    localStorage.setItem("model", m)
    setModel(m)
    setState(demo(m))
  }
  function disconnect() {
    const connection = session.current
    session.current = null
    void connection?.close()
    setStatus("demo")
    setState(demo(model))
  }
  async function connect() {
    if (status !== "demo") return
    setStatus("connecting")
    setState({})
    warn("")
    try {
      const connection = new Session(await choosePort(), model)
      session.current = connection
      connection.onData = (next) => {
        if (connection !== session.current) return
        setState(next)
        if (next.battery || next.firmware) setStatus("live")
      }
      connection.onLost = () => {
        if (connection !== session.current) return
        disconnect()
        warn("Connexion interrompue ou sans réponse. Retour à la démo.")
      }
      connection.onWarning = warn
      connection.onEvent = (frame) => events.current(frame)
      await connection.start()
    } catch (error) {
      disconnect()
      if (error instanceof DOMException && error.name === "NotFoundError") return
      warn(
        error instanceof Error && !(error instanceof DOMException)
          ? error.message
          : "Connexion impossible. Vérifiez le jumelage et fermez les autres applications audio.",
      )
    }
  }
  function change(next: Change) {
    try {
      if (status === "demo") setState({ ...state, ...update(model, state, next).patch })
      if (status === "live") session.current?.change(next)
    } catch {
      warn("Réglage indisponible sur cet appareil.")
    }
  }
  return {
    model,
    profile: profile(model),
    state,
    status,
    notice,
    warn,
    select,
    connect,
    disconnect,
    change,
    events,
    refresh: () => session.current?.refresh(),
  }
}
export type Device = ReturnType<typeof useDevice>
