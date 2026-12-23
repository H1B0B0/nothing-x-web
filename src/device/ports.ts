const service = "aeac4a03-dff5-498f-843a-34487cf133eb"

export async function choosePort() {
  if (!navigator.serial)
    throw Error("Utilisez Chrome sur Android ou sur ordinateur en HTTPS ou sur localhost.")
  return navigator.serial.requestPort({
    allowedBluetoothServiceClassIds: [service],
    filters: [{ bluetoothServiceClassId: service }],
  })
}

// The service UUID identifies the protocol, not a model or an individual pair.
// Never guess between two grants, even if only one is currently connected.
async function authorizedPort() {
  const ports = (await navigator.serial.getPorts()).filter(
    (port) => port.getInfo().bluetoothServiceClassId?.toString().toLowerCase() === service,
  )
  return ports.length === 1 && ports[0].connected === true ? ports[0] : null
}

// Chrome may still be releasing the previous document's port after reload.
// Recheck the grant and the object identity before retrying only the open operation.
export function retryOpening(port: SerialPort) {
  const delays = [250, 600, 1200]
  return async (error: unknown) => {
    if (!(error instanceof DOMException) || !["InvalidStateError", "NetworkError"].includes(error.name))
      return false
    const delay = delays.shift()
    if (!delay) return false
    await new Promise((resolve) => setTimeout(resolve, delay))
    return (
      !document.hidden &&
      localStorage.getItem("reconnect") !== "off" &&
      (await authorizedPort()) === port
    )
  }
}

export function watchPorts(
  onChange: (port: SerialPort | null, reconnected: boolean) => void,
  restoring = false,
) {
  const serial = navigator.serial
  if (!serial?.getPorts) return
  let revision = 0
  // Android can report an empty list or a disconnected port before the Bluetooth stack resumes.
  const delays = restoring ? [300, 900, 1800] : []
  let timer: number | undefined

  async function scan(event?: Event) {
    clearTimeout(timer)
    const current = ++revision
    if (document.hidden) return
    try {
      const port = await authorizedPort()
      if (current !== revision || document.hidden) return
      onChange(port, event?.type === "connect" && event.target === port)
      if (!port && delays.length) timer = window.setTimeout(scan, delays.shift())
    } catch {
      if (current === revision) onChange(null, false)
    }
  }

  function resume() {
    if (!document.hidden) void scan()
  }
  serial.addEventListener("connect", scan)
  serial.addEventListener("disconnect", scan)
  document.addEventListener("visibilitychange", resume)
  window.addEventListener("pageshow", resume)
  void scan()
  return () => {
    revision++
    clearTimeout(timer)
    serial.removeEventListener("connect", scan)
    serial.removeEventListener("disconnect", scan)
    document.removeEventListener("visibilitychange", resume)
    window.removeEventListener("pageshow", resume)
  }
}

export function portError(error: unknown) {
  if (!(error instanceof DOMException))
    return error instanceof Error ? error.message : "Connexion impossible."
  const messages: Record<string, string> = {
    InvalidStateError: "Port déjà ouvert ou occupé.",
    NetworkError: "Chrome n’a pas pu ouvrir le canal Bluetooth.",
    SecurityError: "Accès au port refusé par le navigateur.",
    NotAllowedError: "Autorisation Bluetooth refusée.",
    NotFoundError: "Appareil Bluetooth introuvable.",
  }
  return (messages[error.name] ?? "Connexion impossible.") + " (" + error.name + ")"
}
