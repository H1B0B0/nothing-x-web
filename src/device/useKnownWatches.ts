import { useEffect, useState } from "react"
import { identifyWatch, type WatchModel } from "./watchModels"

type KnownWatch = { source: BluetoothDevice; model: WatchModel; image: string; nearby: boolean }

// getDevices() includes grants for powered-off watches. Only a recent
// advertisement can establish presence without opening a GATT connection.
export function useKnownWatches(enabled: boolean) {
  const [known, setKnown] = useState<KnownWatch[]>([])
  useEffect(() => {
    if (!enabled || typeof navigator.bluetooth?.getDevices !== "function") return
    let active: AbortController | undefined

    function stop() {
      active?.abort()
    }

    async function refresh() {
      stop()
      setKnown([])
      if (document.hidden) return
      const controller = new AbortController()
      active = controller
      const { signal } = controller
      const devices = await navigator.bluetooth.getDevices().catch(() => [])
      if (signal.aborted) return

      const watches = new Map<string, KnownWatch>()
      for (const source of devices) {
        const { model, image } = identifyWatch(source.name ?? "", "")
        if (model && image && source.id) watches.set(source.id, { source, model, image, nearby: false })
      }
      const list = [...watches.values()]
      setKnown(list)

      const listeners = list.filter(({ source }) => typeof source.watchAdvertisements === "function")
      if (!listeners.length) return
      const limit = window.setTimeout(() => {
        controller.abort()
        setKnown(list)
      }, 15_000)
      signal.addEventListener("abort", () => clearTimeout(limit), { once: true })
      for (const { source } of listeners) {
        source.addEventListener(
          "advertisementreceived",
          () => {
            if (!signal.aborted)
              setKnown((rows) =>
                rows.map((row) => (row.source === source ? { ...row, nearby: true } : row)),
              )
          },
          { signal, once: true },
        )
        // A missing radio or unsupported listener leaves the grant usable.
        if (!source.watchingAdvertisements) void source.watchAdvertisements({ signal }).catch(() => {})
      }
    }

    void refresh()
    document.addEventListener("visibilitychange", refresh)
    window.addEventListener("pagehide", stop)
    return () => {
      stop()
      document.removeEventListener("visibilitychange", refresh)
      window.removeEventListener("pagehide", stop)
    }
  }, [enabled])
  return enabled ? known : []
}
