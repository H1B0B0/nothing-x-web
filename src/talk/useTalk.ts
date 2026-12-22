import { useEffect, useRef, useState } from "react"
import type { Device } from "../device/useDevice"
import { candidate, matchingPair } from "./events"
import { signal, type Bridge } from "./bridge"

type Source = "Boîtier" | "Clavier" | "Bouton"
export function useTalk(d: Device, dialogOpen: boolean) {
  const [active, setActive] = useState<Source | null>(null)
  const [bridge, setBridge] = useState<Bridge | null>(null)
  const [samples, record] = useState<string[]>([])
  const [learning, learn] = useState(false)
  const [armed, arm] = useState(false)
  const [key, setKey] = useState("Space")
  const [message, report] = useState("")
  const pair = matchingPair(samples)
  const source = useRef<Source | null>(null)
  function release(from?: Source) {
    if (from && source.current !== from) return
    source.current = null
    setActive(null)
  }
  function hold(from: Source) {
    if (source.current || learning) return
    source.current = from
    setActive(from)
  }
  function reset() {
    arm(false)
    learn(false)
    record([])
    report("")
    release()
  }
  function calibrate() {
    reset()
    learn(true)
  }
  useEffect(() => {
    reset()
    setBridge(null)
  }, [d.status, d.model])
  useEffect(() => {
    if (!learning) return
    if (samples.length === 4) {
      learn(false)
      if (!matchingPair(samples)) report("Signaux différents. Recommencez sans manipuler les écouteurs.")
      return
    }
    const timer = setTimeout(() => {
      learn(false)
      report("Aucun cycle complet reçu. Ce firmware peut ne pas transmettre TALK.")
    }, 12000)
    return () => clearTimeout(timer)
  }, [learning, samples])
  useEffect(() => {
    d.events.current = (frame) => {
      if (!d.profile.talk || d.status !== "live") return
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
        dialogOpen ||
        learning ||
        e.code !== key ||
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
      if (e.code === key) release("Clavier")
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
  }, [dialogOpen, key, learning])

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
    message,
    pair,
    calibrate,
    reset,
  }
}
export type Talk = ReturnType<typeof useTalk>
