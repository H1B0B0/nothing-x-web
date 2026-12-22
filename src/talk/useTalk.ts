import { useEffect, useEffectEvent, useRef, useState } from "react"
import type { Device } from "../device/useDevice"
import { candidate, createProbe, matchingPair } from "./events"
import { keys, signal, type Target, type Bridge } from "./bridge"
import { useMeter } from "./useMeter"
import { useWalkie } from "./useWalkie"

type Source = "Boîtier" | "Clavier" | "Bouton"
export function useTalk(d: Device, dialogOpen: boolean) {
  const live = d.status === "live"
  const walkie = useWalkie(d)
  const meter = useMeter(live && walkie.on, d.warn)
  const [active, setActive] = useState<Source | null>(null)
  const [bridge, setBridge] = useState<Bridge | null>(null)
  const [samples, record] = useState<string[]>([])
  const [learning, learn] = useState(false)
  const [armed, arm] = useState(false)
  const savedKey = localStorage.getItem("discordKey") || ""
  const [key, setKey] = useState(keys.includes(savedKey) ? savedKey : "F13")
  const [target, setTarget] = useState<Target>(
    localStorage.getItem("target") === "Teams" ? "Teams" : "Discord",
  )
  useEffect(() => {
    localStorage.setItem("discordKey", key)
    localStorage.setItem("target", target)
  }, [key, target])
  const probe = useRef<ReturnType<typeof createProbe> | null>(null)
  const [progress, setProgress] = useState({ seconds: 12, frames: 0, notifications: 0 })
  const [diagnostic, setDiagnostic] = useState("")
  const [message, report] = useState("")
  const pair = matchingPair(samples)
  const source = useRef<Source | null>(null)
  function release(from?: Source) {
    if (from && source.current !== from) return
    source.current = null
    setActive(null)
  }
  function hold(from: Source) {
    if (!d.profile.talk || source.current || learning) return
    source.current = from
    setActive(from)
  }
  function reset() {
    probe.current = null
    setDiagnostic("")
    arm(false)
    learn(false)
    record([])
    report("")
    release()
  }
  function calibrate() {
    if (d.status !== "live" || !d.profile.talk) return
    reset()
    setProgress({ seconds: 12, frames: 0, notifications: 0 })
    probe.current = createProbe()
    d.checkLink()
    learn(true)
  }
  useEffect(() => {
    reset()
    setBridge(null)
  }, [d.status, d.model])
  const finish = useEffectEvent(() => {
    const current = probe.current
    if (!current) return
    probe.current = null
    learn(false)
    const flag = (value?: boolean) => (value === undefined ? "?" : value ? "on" : "off")
    setDiagnostic(
      [
        "Ear (3) · TALK · Web Serial",
        "Super Mic " + flag(d.state.mic) + " · Talkie-walkie " + flag(d.state.walkie),
        "Réponse batterie ou firmware · " + (current.responded ? "oui" : "non"),
        "Signaux candidats · " + samples.length + "/4",
        current.summary(),
      ].join("\n"),
    )
    if (pair) return
    if (samples.length === 4) report("Signaux différents. Recommencez sans manipuler les écouteurs.")
    else if (samples.length)
      report("Signal incomplet. Maintenez TALK une seconde puis relâchez, deux fois.")
    else if (current.responded)
      report(
        "Les Ear (3) répondent, mais aucun appui TALK n’a été reconnu. Le boîtier peut changer de micro sans le signaler au navigateur.",
      )
    else if (current.count) report("Des données ont été reçues, mais aucun signal d’appui reconnu.")
    else report("Aucune donnée reçue pendant le test. Reconnectez les Ear (3) puis réessayez.")
  })
  useEffect(() => {
    if (!learning) return
    const until = performance.now() + 12000
    const timer = setTimeout(finish, 12000)
    const update = setInterval(() => {
      const current = probe.current
      if (!current) return
      const seconds = Math.max(0, Math.ceil((until - performance.now()) / 1000))
      setProgress({ seconds, frames: current.count, notifications: current.notifications })
    }, 250)
    return () => {
      clearTimeout(timer)
      clearInterval(update)
    }
  }, [learning])
  useEffect(() => {
    if (learning && samples.length === 4) finish()
  }, [learning, samples])
  useEffect(() => {
    d.events.current = (frame) => {
      if (!d.profile.talk || d.status !== "live") return
      probe.current?.add(frame)
      const id = candidate(frame)
      if (!id) return
      if (learning) setSamples(id)
      else if (armed && pair) {
        if (id === pair.down) hold("Boîtier")
        if (id === pair.up) release("Boîtier")
      }
    }
    function setSamples(id: string) {
      record((prev) => (prev.length < 4 ? [...prev, id] : prev))
    }
    return () => {
      d.events.current = () => {}
    }
  })
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (
        !d.profile.talk ||
        d.status !== "demo" ||
        dialogOpen ||
        learning ||
        e.code !== "Space" ||
        e.repeat ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.shiftKey
      )
        return
      if (
        e.target instanceof HTMLElement &&
        e.target.closest("button,select,input,textarea,a,[contenteditable]")
      )
        return
      e.preventDefault()
      hold("Clavier")
    }
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") release("Clavier")
    }
    const blur = () => {
      if (source.current !== "Boîtier") release()
    }
    const hide = () => release()
    window.addEventListener("keydown", down)
    window.addEventListener("keyup", up)
    window.addEventListener("blur", blur)
    window.addEventListener("pagehide", hide)
    return () => {
      window.removeEventListener("keydown", down)
      window.removeEventListener("keyup", up)
      window.removeEventListener("blur", blur)
      window.removeEventListener("pagehide", hide)
    }
  }, [dialogOpen, d.profile.talk, d.status, learning])

  useEffect(() => {
    if (!active) return
    const stop = setTimeout(() => release(), 30000)
    let live = true
    let pending = false
    async function heartbeat() {
      if (!bridge || pending) return
      pending = true
      try {
        await signal(bridge, "down")
      } catch {
        if (live) {
          release()
          setBridge(null)
          d.warn("Relais interrompu. Retour au mode visuel.")
        }
      } finally {
        pending = false
      }
    }
    void heartbeat()
    const timer = bridge ? setInterval(heartbeat, 400) : undefined
    return () => {
      live = false
      clearTimeout(stop)
      clearInterval(timer)
      if (bridge) void signal(bridge, "up").catch(() => {})
    }
  }, [active, bridge])
  return {
    live,
    walkie,
    meter,
    active,
    hold,
    release,
    bridge,
    setBridge,
    samples,
    learning,
    armed,
    arm,
    key,
    setKey,
    target,
    setTarget,
    message,
    diagnostic,
    progress,
    pair,
    calibrate,
    reset,
  }
}
export type Talk = ReturnType<typeof useTalk>
