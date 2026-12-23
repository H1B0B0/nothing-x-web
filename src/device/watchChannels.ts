// Service descriptors in WatchPluginImpl. Only inspect the GATT properties.
// Never subscribe to, read or write any private characteristic in this check.
const face = (suffix: string) => "02f00000-0000-0000-0000-00000000" + suffix
const channels = [
  { id: 0xfff0, receive: 0xfff1, send: 0xfff2, label: "Commandes" },
  { id: 0xffd0, receive: 0xffd1, send: 0xffd2, label: "Association" },
  { id: face("ffe0"), receive: face("ffe2"), send: face("ffe1"), label: "Cadrans" },
]
export const watchServices = channels.map((c) => c.id)

export async function inspectChannels(server: BluetoothRemoteGATTServer, signal: AbortSignal) {
  const results = []
  // Serialize GATT discovery for Bluetooth stacks that reject parallel operations.
  for (const channel of channels) {
    signal.throwIfAborted()
    const { id, receive, send, label } = channel
    const code = typeof id === "string" ? id.slice(-4).toUpperCase() : id.toString(16).toUpperCase()
    try {
      const service = await server.getPrimaryService(id)
      signal.throwIfAborted()
      const rx = (await service.getCharacteristic(receive)).properties
      signal.throwIfAborted()
      const tx = (await service.getCharacteristic(send)).properties
      results.push({
        label,
        code,
        status:
          (rx.notify || rx.indicate) && (tx.write || tx.writeWithoutResponse) ? "Exposé" : "Partiel",
      })
    } catch (error) {
      const reason = error instanceof Error ? error.name : ""
      results.push({
        label,
        code,
        status:
          reason === "SecurityError"
            ? "Non autorisé"
            : reason === "NotFoundError"
              ? "Non trouvé"
              : "Indisponible",
      })
    }
  }
  return results
}
