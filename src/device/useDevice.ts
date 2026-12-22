import { useEffect, useRef, useState } from "react"
import { profile, devices, type Model } from "./models"
import { demo, update, type Change, type State } from "./settings"
import { choosePort, Session, type Timings } from "./session"
import type { Frame } from "./protocol"

type Status = "disconnected" | "connecting" | "live" | "demo"

export function useDevice() {
  const saved = localStorage.getItem("model") ?? ""
  const [model, setModel] = useState<Model>(Object.hasOwn(devices, saved) ? (saved as Model) : "B173")
  const [timings, setTimings] = useState<Timings>({})
  const [pending, setPending] = useState<Pick<State, "anc" | "eq">>({})
  const [state, setState] = useState<State>({})
  const [status, setStatus] = useState<Status>("disconnected")
  const [notice, warn] = useState("")
  const session = useRef<Session | null>(null)
  const attempt = useRef(0)
  const events = useRef<(frame: Frame) => void>(() => {})

  function disconnect() {
    // Invalidate late responses from the chooser and any previous serial session.
    attempt.current++
    void session.current?.close()
    session.current = null
    setStatus("disconnected")
    setTimings({})
    setState({})
    setPending({})
    warn("")
  }
  useEffect(() => {
    window.addEventListener("pagehide", disconnect)
    return () => {
      window.removeEventListener("pagehide", disconnect)
      attempt.current++
      void session.current?.close()
    }
  }, [])
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => warn(""), 6000)
    return () => clearTimeout(id)
  }, [notice])
  function select(m: Model) {
    if (status !== "demo" && status !== "disconnected") return
    localStorage.setItem("model", m)
    setModel(m)
    if (status === "demo") setState(demo(m))
  }
  function startDemo() {
    if (status !== "disconnected") return
    warn("")
    setState(demo(model))
    setStatus("demo")
  }
  async function connect() {
    if (status !== "demo" && status !== "disconnected") return
    const id = ++attempt.current
    setStatus("connecting")
    setState({})
    setPending({})
    warn("")
    try {
      const port = await choosePort()
      if (attempt.current !== id) return
      const connection = new Session(port, model)
      session.current = connection
      connection.onData = (next, preview, times) => {
        if (connection !== session.current) return
        setTimings(times)
        setPending(preview)
        setState(next)
        setStatus("live")
      }
      connection.onLost = () => {
        if (connection !== session.current) return
        disconnect()
        warn("Connexion interrompue ou sans réponse. Vérifiez le Bluetooth et réessayez.")
      }
      connection.onWarning = warn
      connection.onEvent = (frame) => events.current(frame)
      await connection.start()
    } catch (error) {
      if (attempt.current !== id) return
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
    pending,
    timings,
    status,
    hasControls: status === "live" || status === "demo",
    notice,
    warn,
    select,
    connect,
    disconnect,
    startDemo,
    change,
    events,
    checkLink: () => session.current?.checkLink(),
    refresh: () => session.current?.refresh(),
  }
}
export type Device = ReturnType<typeof useDevice>
