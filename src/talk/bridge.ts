export type Target = "Discord" | "Teams"
export type Bridge = { target: Target; token: string }

export async function signal({ target, token }: Bridge, event: "check" | "down" | "up") {
  const response = await fetch("http://127.0.0.1:39173/" + target + "/" + event, {
    method: "POST",
    headers: { Authorization: "Bearer " + token },
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(900),
  })
  if (!response.ok) throw Error("Relais indisponible")
}
