import { useCallback, useEffect, useRef, useState } from "react"

const build = document.querySelector<HTMLMetaElement>('meta[name="nxw-build"]')?.content
const workers = build && "serviceWorker" in navigator ? navigator.serviceWorker : undefined
type Status = "idle" | "checking" | "current" | "ready" | "error"

export function useUpdates() {
  const [status, setStatus] = useState<Status>("idle")
  const lastCheck = useRef(0)
  const checking = useRef(false)

  const check = useCallback(async (manual = true) => {
    if (!workers || checking.current) return
    if (!manual && Date.now() - lastCheck.current < 60000) return
    checking.current = true
    lastCheck.current = Date.now()
    if (manual) setStatus("checking")
    try {
      if (!navigator.onLine) throw Error()
      const registration = await workers.getRegistration("/")
      if (!registration) {
        await workers.register("/sw.js", { updateViaCache: "none" })
        return
      }
      await registration.update()
      const next = registration.installing
      if (next && manual) {
        next.addEventListener("statechange", () => {
          if (next.state === "redundant") setStatus((s) => (s === "checking" ? "error" : s))
        })
      }
      if (!next && !registration.waiting && registration.active?.state === "activated")
        workers.controller?.postMessage("nxw-build")
    } catch {
      if (manual) setStatus("error")
    } finally {
      checking.current = false
    }
  }, [])

  useEffect(() => {
    if (!workers) return
    // A resumed window may have missed controllerchange while Android suspended it.
    function identify() {
      workers?.controller?.postMessage("nxw-build")
    }
    function onBuild(event: MessageEvent) {
      if (event.source !== workers?.controller || event.data?.type !== "nxw-build") return
      if (event.data.build !== build) setStatus("ready")
      else setStatus((s) => (s === "checking" ? "current" : s === "ready" ? "idle" : s))
    }
    function resume() {
      if (document.hidden) return
      identify()
      void check(false)
    }
    function online() {
      lastCheck.current = 0
      resume()
    }
    function start() {
      lastCheck.current = Date.now()
      workers
        ?.register("/sw.js", { updateViaCache: "none" })
        .then(identify)
        .catch(() => {})
    }
    workers.addEventListener("message", onBuild)
    workers.addEventListener("controllerchange", identify)
    document.addEventListener("visibilitychange", resume)
    window.addEventListener("pageshow", resume)
    window.addEventListener("online", online)
    if (document.readyState === "complete") start()
    else window.addEventListener("load", start, { once: true })
    return () => {
      workers.removeEventListener("message", onBuild)
      workers.removeEventListener("controllerchange", identify)
      document.removeEventListener("visibilitychange", resume)
      window.removeEventListener("pageshow", resume)
      window.removeEventListener("online", online)
      window.removeEventListener("load", start)
    }
  }, [check])

  useEffect(() => {
    if (status !== "checking") return
    const timeout = setTimeout(() => setStatus("error"), 20000)
    return () => clearTimeout(timeout)
  }, [status])

  return { build, supported: !!workers, status, check }
}
