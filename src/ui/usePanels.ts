import { useEffect, useRef, useState } from "react"
import type { Device } from "../device/useDevice"

const titles = {
  model: "Ajouter un appareil",
  settings: "Réglages",
  gestures: "Commandes",
  install: "Installation",
}
type Panel = keyof typeof titles
function shortcut() {
  const key = location.hash.slice(1)
  return Object.hasOwn(titles, key) ? (key as Panel) : null
}
export function usePanels({ status, hasControls }: Device) {
  const [requested, show] = useState<Panel | null>(shortcut)
  const needsDevice = requested === "gestures"
  const panel = status === "connecting" ? null : needsDevice && !hasControls ? "model" : requested
  useEffect(() => {
    const navigate = () => show(shortcut())
    const launches = (
      window as Window & {
        launchQueue?: { setConsumer: (consume: (params: { targetURL?: string }) => void) => void }
      }
    ).launchQueue
    launches?.setConsumer(({ targetURL }) => {
      if (!targetURL) return
      const url = new URL(targetURL)
      if (
        url.origin !== location.origin ||
        url.pathname !== "/" ||
        !Object.hasOwn(titles, url.hash.slice(1))
      )
        return
      history.replaceState(null, "", url.hash)
      navigate()
    })
    window.addEventListener("hashchange", navigate)
    return () => window.removeEventListener("hashchange", navigate)
  }, [])
  function close() {
    show(null)
    if (location.hash) history.replaceState(null, "", location.pathname)
  }
  const previousStatus = useRef(status)
  useEffect(() => {
    if (previousStatus.current !== status) {
      if (status === "disconnected" || (status === "connecting" && !needsDevice)) close()
      previousStatus.current = status
    }
  }, [status, needsDevice])
  return {
    panel,
    show,
    close,
    title: panel ? titles[panel] : "",
  }
}
