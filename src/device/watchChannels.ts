// Service descriptors in WatchPluginImpl. Only inspect the GATT properties.
// Never subscribe to, read or write a characteristic in this check.
const face = (suffix: string) => "02f00000-0000-0000-0000-00000000" + suffix
const channels = [
  { id: 0xfff0, receive: 0xfff1, send: 0xfff2, label: "Commandes" },
  { id: 0xffd0, receive: 0xffd1, send: 0xffd2, label: "Association" },
  { id: face("ffe0"), receive: face("ffe2"), send: face("ffe1"), label: "Cadrans" },
]
export const watchServices = channels.map((c) => c.id)

// Heart Rate is not a CMF discovery filter. Inspect it only on an identified watch.
const checks = [
  ...channels,
  { id: 0x180d, receive: 0x2a37, send: undefined, label: "Capteur cardiaque" },
]
type Channel = {
  label: string
  code: string
  status: "Exposé" | "Partiel" | "Accès refusé" | "Absent" | "Indisponible"
  properties?: Pick<BluetoothCharacteristicProperties, "notify" | "indicate" | "read">
}

function failure(error: unknown): Channel["status"] {
  const name = error instanceof Error ? error.name : ""
  if (name === "SecurityError" || name === "NotAllowedError") return "Accès refusé"
  if (name === "NotFoundError") return "Absent"
  return "Indisponible"
}

export async function inspectChannels(server: BluetoothRemoteGATTServer, signal: AbortSignal) {
  const results: Channel[] = []
  // Serialize GATT discovery for Bluetooth stacks that reject parallel operations.
  for (const { id, receive, send, label } of checks) {
    signal.throwIfAborted()
    const code = send === undefined ? "180D/2A37" : id.toString(16).slice(-4).toUpperCase()
    let foundService = false
    try {
      const service = await server.getPrimaryService(id)
      foundService = true
      signal.throwIfAborted()
      const rx = (await service.getCharacteristic(receive)).properties
      signal.throwIfAborted()
      if (send === undefined) {
        const properties = { notify: !!rx.notify, indicate: !!rx.indicate, read: !!rx.read }
        results.push({
          label,
          code,
          properties,
          status: properties.notify || properties.indicate ? "Exposé" : "Partiel",
        })
        continue
      }
      const tx = (await service.getCharacteristic(send)).properties
      signal.throwIfAborted()
      results.push({
        label,
        code,
        status:
          (rx.notify || rx.indicate) && (tx.write || tx.writeWithoutResponse) ? "Exposé" : "Partiel",
      })
    } catch (error) {
      signal.throwIfAborted()
      const status = failure(error)
      results.push({ label, code, status: foundService && status === "Absent" ? "Partiel" : status })
    }
  }
  return results
}
