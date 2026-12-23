import { useEffect } from "react"

export function useTransferWakeLock(active: boolean) {
  useEffect(() => {
    const hidden = () => document.hidden || document.visibilityState !== "visible"
    if (!active || hidden() || !("wakeLock" in navigator)) return

    let stopped = false
    let lock: WakeLockSentinel | undefined

    function stop() {
      stopped = true
      document.removeEventListener("visibilitychange", onVisibility)
      window.removeEventListener("pagehide", stop)
      const held = lock
      lock = undefined
      if (held && !held.released) void held.release().catch(() => {})
    }

    function onVisibility() {
      if (hidden()) stop()
    }

    async function acquire() {
      try {
        lock = await navigator.wakeLock?.request("screen")
        // A pending request can resolve after the transfer ended or the page was hidden.
        if (stopped || hidden()) stop()
      } catch {
        // Screen wake lock is optional. A denied request never interrupts the transfer.
      }
    }

    document.addEventListener("visibilitychange", onVisibility)
    window.addEventListener("pagehide", stop)
    void acquire()
    return stop
  }, [active])
}
