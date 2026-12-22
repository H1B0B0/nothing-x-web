import { useEffect, useRef, useState } from "react"
import type { Device } from "../device/useDevice"
import { monitor, route, type Activity } from "./audio"

type Mode = { mic: boolean; walkie: boolean }
type Phase = "idle" | "starting" | "live" | "restoring" | "error"

// The user can opt out. Checking exposed device labels never opens a microphone.
export function useSuggestion(enabled: boolean) {
  const [offer, show] = useState(false)
  const [allowed, setAllowed] = useState(() => localStorage.getItem("callHints") !== "off")
  useEffect(() => {
    const sync = () => setAllowed(localStorage.getItem("callHints") !== "off")
    window.addEventListener("callhints", sync)
    return () => window.removeEventListener("callhints", sync)
  }, [])
  useEffect(() => {
    if (!offer) return
    const timeout = setTimeout(() => show(false), 60000)
    let alert: Notification | undefined
    if (
      !document.hasFocus() &&
      localStorage.getItem("callAlert") === "on" &&
      window.Notification?.permission === "granted"
    ) {
      try {
        alert = new Notification("Ear (3) · Passer en talkie-walkie ?", {
          body: "Changement audio détecté. Ouvrez Nothing X Web pour confirmer.",
          tag: "ear-call",
          icon: "/icon-192.png",
        })
        alert.onclick = () => {
          window.focus()
          alert?.close()
        }
      } catch {
        /* The in-app suggestion remains available. */
      }
    }
    return () => {
      clearTimeout(timeout)
      alert?.close()
    }
  }, [offer])
  useEffect(() => {
    const media = navigator.mediaDevices
    if (!enabled || !allowed || !media?.enumerateDevices) return
    let previous: string | undefined
    let revision = 0
    async function check() {
      const current = ++revision
      try {
        const next = route(await media.enumerateDevices())
        if (current !== revision) return
        if (!next) show(false)
        else if (previous !== undefined && next !== previous) show(true)
        previous = next
      } catch {
        /* No exposed audio devices. The manual shortcut remains available. */
      }
    }
    void check()
    media.addEventListener?.("devicechange", check)
    document.addEventListener("visibilitychange", check)
    return () => {
      revision++
      media.removeEventListener?.("devicechange", check)
      document.removeEventListener("visibilitychange", check)
      show(false)
    }
  }, [enabled, allowed])
  return { offer: enabled && offer, dismiss: () => show(false) }
}

// Mounted per device. Do not infer the end of a call from silence or a
// disappearing window. Doing so could unmute someone still on a call.
export function useCall(device: Device) {
  const { mic, walkie } = device.state
  const supported = device.status === "live" && device.profile.superMic
  const ready = supported && mic !== undefined && walkie !== undefined
  const [phase, setPhase] = useState<Phase>("idle")
  const [activity, setActivity] = useState<Activity>("waiting")
  const original = useRef<Mode | null>(null)
  const suggestion = useSuggestion(ready && phase === "idle" && !walkie)
  const pending = phase === "starting" || phase === "restoring"

  function start() {
    if (!ready || pending) return
    suggestion.dismiss()
    original.current ??= { mic, walkie }
    setActivity("waiting")
    setPhase("starting")
  }
  function finish() {
    if (original.current && !pending) setPhase("restoring")
  }
  function stop() {
    setPhase((current) => (current === "restoring" ? current : "idle"))
  }

  useEffect(() => {
    if (!pending || !original.current) return
    const target = phase === "starting" ? { mic: true, walkie: true } : original.current
    // Wait for the Ear (3) read-back before each dependent write.
    if (target.mic && !mic) device.change({ mic: true })
    else if (mic && target.walkie !== walkie) device.change({ walkie: target.walkie })
    else if (!target.mic && mic) device.change({ mic: false })
    else if (phase === "starting") setPhase("live")
    else {
      original.current = null
      setPhase("idle")
    }
    const timer = setTimeout(() => setPhase("error"), 4000)
    return () => clearTimeout(timer)
  }, [phase, mic, walkie])

  useEffect(() => {
    if (phase !== "live") return
    if (!ready || !mic || !walkie) {
      stop()
      return
    }
    return monitor(setActivity)
  }, [phase, ready, mic, walkie])

  return {
    supported,
    ready,
    phase,
    activity,
    start,
    finish,
    stop,
    pending,
    suggestion,
    restore: !!original.current,
  }
}
export type Call = ReturnType<typeof useCall>
