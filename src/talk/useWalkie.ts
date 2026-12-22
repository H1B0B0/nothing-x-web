import { useEffect, useEffectEvent, useRef, useState } from "react"
import type { Device } from "../device/useDevice"

export function useWalkie(d: Device) {
  const { mic, walkie } = d.state
  const ready = d.profile.talk && d.hasControls && mic !== undefined && walkie !== undefined
  const on = !!(ready && mic && walkie)
  const [auto, setAuto] = useState(localStorage.getItem("autoWalkieEar3") === "yes")
  const [pending, setPending] = useState<"mic" | "enable" | "disable" | null>(null)
  const attempted = useRef(false)

  function toggle() {
    if (!ready || pending) return
    if (!mic) {
      setPending("mic")
      d.change({ mic: true })
    } else {
      setPending(on ? "disable" : "enable")
      d.change({ walkie: !on })
    }
  }

  const activate = useEffectEvent(toggle)
  const sendWalkie = useEffectEvent(() => d.change({ walkie: true }))
  useEffect(() => {
    if (!ready || d.status !== "live") {
      attempted.current = false
    } else if (auto && !attempted.current) {
      attempted.current = true
      if (!on) activate()
    }
  }, [auto, ready, d.status, on])

  // Only continue once the read-back confirms that Super Mic is enabled.
  useEffect(() => {
    if (!pending) return
    if (!ready || (pending === "disable" ? !walkie : on)) {
      setPending(null)
    } else if (pending === "mic" && mic) {
      setPending("enable")
      sendWalkie()
    }
    const timer = setTimeout(() => setPending(null), 4000)
    return () => clearTimeout(timer)
  }, [pending, ready, mic, walkie, on])

  function remember(value: boolean) {
    attempted.current = false
    setAuto(value)
    localStorage.setItem("autoWalkieEar3", value ? "yes" : "no")
  }
  return { on, ready, pending, toggle, auto, remember }
}
