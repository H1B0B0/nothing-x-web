import { useState } from "react"
import { Watch as WatchIcon, ChevronRight } from "lucide-react"

async function readInfo(server: BluetoothRemoteGATTServer, serviceId: number, field: number) {
  try {
    const service = await server.getPrimaryService(serviceId)
    const characteristic = await service.getCharacteristic(field)
    return await characteristic.readValue()
  } catch {
    return undefined
  }
}

export function Watch() {
  const [pending, setPending] = useState(false)
  const [result, display] = useState("")
  async function read() {
    if (!navigator.bluetooth) {
      display("Web Bluetooth est indisponible dans ce navigateur.")
      return
    }
    setPending(true)
    display("")
    let connection: BluetoothRemoteGATTServer | undefined
    try {
      const watch = await navigator.bluetooth.requestDevice({
        filters: [
          "CMF Watch",
          "CMF WATCH",
          "CMF by Nothing",
          "Watch Pro",
          "Watch 3 Pro",
          "WATCH PRO",
          "WATCH 3 PRO",
        ].map((namePrefix) => ({ namePrefix })),
        optionalServices: [0x180f, 0x180a],
      })
      connection = await watch.gatt?.connect()
      if (!connection) throw Error()
      const battery = await readInfo(connection, 0x180f, 0x2a19)
      const level = battery?.byteLength === 1 ? battery.getUint8(0) : undefined
      const version = await readInfo(connection, 0x180a, 0x2a26)
      const firmware = version
        ? new TextDecoder()
            .decode(version)
            .replace(/[^a-zA-Z0-9._-]/g, "")
            .slice(0, 40)
        : ""
      const data = [
        level !== undefined && level <= 100 ? level + "%" : "",
        firmware ? "Firmware " + firmware : "",
      ].filter(Boolean)
      display(
        (watch.name || "Montre CMF") +
          " · " +
          (data.join(" · ") || "Aucune information standard exposée par cette montre."),
      )
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "NotFoundError"))
        display(
          "Impossible de lire la montre. Vérifiez le Bluetooth et la connexion de la montre au téléphone.",
        )
    } finally {
      connection?.disconnect()
      setPending(false)
    }
  }
  return (
    <details className="group rounded-2xl bg-tile px-4 text-sm">
      <summary className="row cursor-pointer list-none py-4 font-medium">
        <WatchIcon size={18} />
        <span className="flex-1">Montres CMF · expérimental</span>
        <ChevronRight size={16} className="group-open:rotate-90" />
      </summary>
      <p className="mb-3 text-soft">
        Lecture ponctuelle de la batterie et du firmware si la montre expose les services Bluetooth
        standard. Aucune donnée de santé.
      </p>
      <button className="pill mb-4 bg-ink text-page" disabled={pending} onClick={read}>
        {pending ? "Lecture…" : "Choisir une montre"}
      </button>
      {result && (
        <p role="status" className="break-words pb-4">
          {result}
        </p>
      )}
    </details>
  )
}
