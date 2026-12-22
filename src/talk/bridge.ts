export type Target = "Discord" | "Teams"
export const keys = ["F8", "F9", "F13", "F14", "F15"]
export type Bridge = { target: Target; token: string; key: string }
export function shortcut(target: Target, key: string) {
  return target === "Discord" ? key : /Mac/.test(navigator.platform) ? "⌥ + Espace" : "Ctrl + Espace"
}

export async function signal({ target, token, key }: Bridge, event: "check" | "down" | "up") {
  const binding = target === "Discord" ? "Discord/" + key : "Teams"
  const response = await fetch("http://127.0.0.1:39173/" + binding + "/" + event, {
    method: "POST",
    headers: { Authorization: "Bearer " + token },
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(900),
  })
  if (!response.ok) throw Error("Relais indisponible")
}
