import type { Device } from "../device/useDevice"
import { devices, batteryLabels } from "../device/models.ts"

export function menuState(device: Device, visible: boolean) {
  if (!visible || device.status !== "live" || !device.active) return { id: 0 }
  const { state, profile } = device
  return {
    id: device.active.id,
    name: devices[device.model],
    battery: profile.batteryIds
      .flatMap((id) => {
        const cell = state.battery?.[id]
        return cell ? [batteryLabels[id] + " " + cell.percent + "%" + (cell.charging ? " ⚡" : "")] : []
      })
      .join("   "),
    anc: profile.anc ? state.anc : undefined,
    mic: profile.superMic ? state.mic : undefined,
    walkie: profile.superMic && state.mic ? state.walkie : undefined,
  }
}

// The menu can only operate on the exact live session that rendered the command.
export function dispatchMenu(device: Device, visible: boolean, text: string) {
  const view = menuState(device, visible)
  if (!view.id || text.length > 100) return
  const [id, action, ...extra] = text.split(" ")
  if (id !== String(view.id) || extra.length) return
  if (action === "refresh") return device.refresh()
  if (action === "mic" && view.mic !== undefined) return device.change({ mic: !view.mic })
  if (action === "walkie" && view.walkie !== undefined) return device.change({ walkie: !view.walkie })
  if (view.anc !== undefined && ["1", "5", "7"].includes(action)) device.change({ anc: Number(action) })
}

export const validCode = (code: string) => /^[a-f0-9]{32}$/.test(code)

// The pairing code never crosses the socket, even if another local app takes the port.
export async function proof(code: string, message: string) {
  const bytes = new TextEncoder()
  const key = await crypto.subtle.importKey(
    "raw",
    bytes.encode(code),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  )
  const data = await crypto.subtle.sign("HMAC", key, bytes.encode(message))
  return btoa(String.fromCharCode(...new Uint8Array(data)))
}
