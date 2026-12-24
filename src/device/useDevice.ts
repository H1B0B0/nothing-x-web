import { useEffect, useEffectEvent, useRef, useState } from "react"
import { profile, devices, type Model } from "./models"
import { variant } from "./variants"
import { choosePort, portError, retryOpening, watchPorts } from "./ports"
import { demo, update, type Change, type State } from "./settings"
import { Session, type Progress, type Preview } from "./session"
import { useSessions, type Product } from "./useSessions"

type Status = "disconnected" | "connecting" | "live" | "demo"
function savedModel(key: string) {
  const value = localStorage.getItem(key)
  return value && Object.hasOwn(devices, value) ? (value as Model) : null
}

export function useDevice(onAudioSelected: () => void, watchActive: boolean) {
  const links = useSessions()
  const [draft, setModel] = useState<Model>(
    () => savedModel("lastConnectedModel") ?? savedModel("model") ?? "B173",
  )
  const [finish, setProduct] = useState(() => variant(localStorage.getItem("lastProduct")))
  const [simulation, setSimulation] = useState<State | null>(null)
  const [connecting, setConnecting] = useState(false)
  const active = connecting ? undefined : links.active
  const model = active?.model ?? draft
  const product = active ? active.product : finish
  const status: Status = connecting
    ? "connecting"
    : active
      ? "live"
      : simulation
        ? "demo"
        : "disconnected"
  const state: State = active?.state ?? simulation ?? {}
  const pending: Preview = active?.pending ?? {}
  const [progress, setProgress] = useState<Progress | null>(null)
  const [failure, setFailure] = useState("")
  const [choosing, setChoosing] = useState(false)
  const [available, setAvailable] = useState<SerialPort | null>(null)
  const [automatic, setAutomatic] = useState(() => localStorage.getItem("reconnect") !== "off")
  const [notice, warn] = useState("")
  const session = useRef<Session | null>(null)
  const attempt = useRef(0)
  const [startup] = useState(() => {
    const navigation = performance.getEntriesByType("navigation")[0] as
      PerformanceNavigationTiming | undefined
    return {
      reload: navigation?.type === "reload",
      watch: navigation?.type === "reload" && !!sessionStorage.getItem("nxw.activeWatch"),
      paused: !!sessionStorage.getItem("nxw.audioPaused"),
    }
  })
  const restoring = useRef(startup.reload)
  const paused = useRef<"manual" | "failed" | null>(startup.paused ? "manual" : null)
  const chooserTimer = useRef<number | undefined>(undefined)

  function reset() {
    // A native chooser can't be dismissed by the page. Ignore any late selection.
    attempt.current++
    clearTimeout(chooserTimer.current)
    void session.current?.close()
    session.current = null
    setFailure("")
    setConnecting(false)
    setProgress(null)
    setChoosing(false)
    setSimulation(null)
    setAvailable(null)
    warn("")
  }

  function disconnect() {
    paused.current = "manual"
    if (active || connecting) sessionStorage.setItem("nxw.audioPaused", "1")
    if (active) links.remove(active.session)
    reset()
  }

  function fail(message: string) {
    paused.current = "failed"
    reset()
    if (links.list.length) warn(message)
    else setFailure(message)
  }

  function enableReconnect(value: boolean) {
    paused.current = value ? null : "manual"
    if (value) sessionStorage.removeItem("nxw.audioPaused")
    else if (session.current && !connecting) reset()
    setAutomatic(value)
    localStorage.setItem("reconnect", value ? "on" : "off")
  }

  useEffect(() => {
    function hide() {
      restoring.current = true
      reset()
    }
    window.addEventListener("pagehide", hide)
    return () => {
      window.removeEventListener("pagehide", hide)
      attempt.current++
      clearTimeout(chooserTimer.current)
      void session.current?.close()
    }
  }, [])

  const detect = useEffectEvent((port: SerialPort | null, reconnected: boolean) => {
    if (status !== "disconnected" || session.current) return
    // A pageshow scan can finish after the first packet and before React
    // commits the session. Only an explicit picker may refocus an open port.
    if (port && links.find(port)) return
    setAvailable(port)
    if (reconnected && paused.current === "failed") paused.current = null
    const last = savedModel("lastConnectedModel")
    if (!port || !last || !automatic || paused.current || localStorage.getItem("reconnect") === "off")
      return
    // A PWA update reloads /#install. Restore the link without dismissing the open panel.
    const panel = location.hash === "#install" || location.hash === "#settings"
    const shortcut = ["#quick", "#gestures", "#equalizer"].includes(location.hash)
    if (document.querySelector("dialog[open]") && !panel && !shortcut) return
    const retry = restoring.current
    // A returning headset must not unmount an active watch and end its private session.
    const keepWatch = retry ? startup.watch : watchActive
    restoring.current = false
    void connect(port, last, variant(localStorage.getItem("lastProduct")), {
      background: panel || keepWatch,
      keepWatch,
      retry,
    })
  })
  useEffect(() => {
    if (status !== "disconnected") return
    return watchPorts(
      detect,
      restoring.current && automatic && !paused.current && !!savedModel("lastConnectedModel"),
    )
  }, [status, automatic])

  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => warn(""), 6000)
    return () => clearTimeout(id)
  }, [notice])

  // Also bound the UI when a browser or development reload drops the port callbacks.
  const opened = !!progress?.opened
  useEffect(() => {
    if (status !== "connecting") return
    const id = attempt.current
    const guard = window.setTimeout(
      () => {
        if (id === attempt.current) fail("Connexion expirée. Réessayez depuis Chrome.")
      },
      choosing ? 31000 : 11000,
    )
    return () => clearTimeout(guard)
  }, [status, choosing, opened])

  function select(m: Model, detected: ReturnType<typeof variant> = null) {
    if (connecting) return
    localStorage.setItem("model", m)
    setModel(m)
    setProduct(detected)
    if (simulation) setSimulation(demo(m))
  }

  function startDemo() {
    if (status !== "disconnected") return
    setFailure("")
    setProgress(null)
    warn("")
    setSimulation(demo(model))
  }

  async function connect(
    known?: SerialPort,
    selected = draft,
    identified: Product = finish,
    resume?: { background: boolean; keepWatch: boolean; retry: boolean },
  ) {
    if (connecting) return
    if (session.current) reset()
    const id = ++attempt.current
    paused.current = "manual"
    setModel(selected)
    setProduct(identified)
    setProgress(null)
    setFailure("")
    setConnecting(!resume?.background)
    setChoosing(!known)
    setSimulation(null)
    setAvailable(null)
    warn("")
    try {
      if (!known) {
        chooserTimer.current = window.setTimeout(() => {
          if (id !== attempt.current) return
          reset()
          warn("Sélection expirée. Fermez le sélecteur du navigateur et réessayez.")
        }, 30000)
      }
      const port = known ?? (await choosePort())
      if (attempt.current !== id) return
      clearTimeout(chooserTimer.current)
      setChoosing(false)
      const existing = links.find(port)
      if (existing) {
        sessionStorage.removeItem("nxw.audioPaused")
        links.select(existing)
        onAudioSelected()
        setConnecting(false)
        paused.current = null
        return
      }
      if (port.connected === false) {
        fail("Le Bluetooth est déconnecté. Connectez vos écouteurs dans les réglages du système.")
        return
      }
      const connection = new Session(port, selected)
      let connectionProgress: Progress = { opened: false, sent: 0, bytes: 0, frames: 0 }
      setProgress(connectionProgress)
      connection.onProgress = (value) => {
        connectionProgress = value
        if (session.current === connection) setProgress(value)
      }
      session.current = connection
      connection.onData = (state, pending, timings) => {
        if (links.find(port) === connection) {
          links.update(connection, state, pending, timings)
          return
        }
        if (connection !== session.current) return
        session.current = null
        attempt.current++
        paused.current = null
        setConnecting(false)
        setProgress(null)
        links.add(port, {
          id,
          model: selected,
          product: identified,
          session: connection,
          state,
          pending,
          timings,
        })
        if (!resume?.keepWatch) onAudioSelected()
        sessionStorage.removeItem("nxw.audioPaused")
        localStorage.setItem("lastConnectedModel", selected)
        if (identified?.model === selected) localStorage.setItem("lastProduct", identified.sku)
        else localStorage.removeItem("lastProduct")
      }
      connection.onLost = () => {
        if (links.find(port) === connection) {
          links.remove(connection)
          warn(devices[selected] + " · Connexion interrompue. Vérifiez le Bluetooth.")
        } else if (session.current === connection) {
          fail(
            connectionProgress.opened
              ? "Appareil sans réponse."
              : "Ouverture du port expirée ou interrompue.",
          )
          setProgress(connectionProgress)
        }
      }
      connection.onWarning = (message) => warn(devices[selected] + " · " + message)
      await connection.start(retryOpening(port, resume ? (resume.retry ? "reload" : "auto") : "manual"))
    } catch (error) {
      if (attempt.current !== id) return
      if (error instanceof DOMException && error.name === "NotFoundError" && !session.current)
        return reset()
      fail(portError(error))
    }
  }

  function change(next: Change) {
    if (
      status === "live" &&
      next.dual !== undefined &&
      ["B155", "B164", "B168", "B172"].includes(model) &&
      !window.confirm("Changer la double connexion peut redémarrer les écouteurs. Continuer ?")
    )
      return
    try {
      if (status === "demo") {
        const patch = update(model, state, next).patch
        if (patch.anc && patch.anc < 5) patch.lastAnc = patch.anc
        if (patch.eq !== undefined && profile(model).presetIds.includes(patch.eq))
          patch.lastPreset = patch.eq
        setSimulation({ ...state, ...patch })
      }
      active?.session.change(next)
    } catch {
      warn("Réglage indisponible sur cet appareil.")
    }
  }
  return {
    model,
    product: product?.model === model ? product : null,
    profile: profile(model, state.firmware),
    state,
    pending,
    timings: active?.timings ?? {},
    audio: links.list,
    active,
    switchAudio: links.select,
    draft,
    finish,
    status,
    choosing,
    progress,
    failure,
    detected: !!available?.connected,
    automatic,
    enableReconnect,
    hasControls: status === "live" || status === "demo",
    notice,
    warn,
    select,
    connect: () => connect(available?.connected ? available : undefined),
    chooseAnother: () => connect(),
    disconnect,
    startDemo,
    change,
    refresh: () => active?.session.refresh(),
  }
}
export type Device = ReturnType<typeof useDevice>
