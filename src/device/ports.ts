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
export function watchPorts(onChange: (port: SerialPort | null, reconnected: boolean) => void) {
  const serial = navigator.serial
  if (!serial?.getPorts) return
  let revision = 0

  async function scan(event?: Event) {
    const current = ++revision
    try {
      const ports = (await serial.getPorts()).filter(
        (port) => port.getInfo().bluetoothServiceClassId?.toString().toLowerCase() === service,
      )
      if (current !== revision) return
      const port = ports.length === 1 && ports[0].connected === true ? ports[0] : null
      onChange(port, event?.type === "connect" && event.target === port)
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
