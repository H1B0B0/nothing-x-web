import { useEffect, useRef, useState } from "react"
import { devices, type Model } from "../device/models"
import type { Device } from "../device/useDevice"

const titles = {
  quick: "Menu rapide",
  model: "Ajouter un appareil",
  settings: "Réglages",
  gestures: "Commandes",
  equalizer: "Égaliseur",
  install: "Installation",
}
type Panel = keyof typeof titles
function linkedModel(hash: string) {
  const code = /^#model=([BE][0-9]{3})$/.exec(hash)?.[1]
  return code && Object.hasOwn(devices, code) ? (code as Model) : null
}
function shortcut(hash = location.hash) {
  if (linkedModel(hash)) return "model"
  const key = hash.slice(1)
  return Object.hasOwn(titles, key) ? (key as Panel) : null
}
export function usePanels({ status, hasControls }: Device) {
  const [requested, show] = useState<Panel | null>(shortcut)
  const [modelLink, setModelLink] = useState(() => linkedModel(location.hash))
  const needsDevice = requested === "gestures" || requested === "quick" || requested === "equalizer"
  const panel = status === "connecting" ? null : needsDevice && !hasControls ? "model" : requested
  useEffect(() => {
    const navigate = () => {
      setModelLink(linkedModel(location.hash))
      show(shortcut())
    }
    const launches = (
      window as Window & {
        launchQueue?: { setConsumer: (consume: (params: { targetURL?: string }) => void) => void }
      }
    ).launchQueue
    launches?.setConsumer(({ targetURL }) => {
      if (!targetURL) return
      const url = new URL(targetURL)
      if (url.origin !== location.origin || url.pathname !== "/" || !shortcut(url.hash)) return
      history.replaceState(null, "", url.hash)
      navigate()
    })
    window.addEventListener("hashchange", navigate)
    // A guide can change the hash between React's first render and this effect.
    navigate()
    return () => window.removeEventListener("hashchange", navigate)
  }, [])
  function close() {
    setModelLink(null)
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
    modelLink,
    show,
    close,
    title: panel ? titles[panel] : "",
  }
}
