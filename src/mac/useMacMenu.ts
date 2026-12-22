import { useState, useEffect, useEffectEvent } from "react"
import type { Device } from "../device/useDevice"
import { dispatchMenu, menuState, proof, validCode } from "./protocol"

export const onMac = /Mac/.test(navigator.platform) && navigator.maxTouchPoints < 2
const storage = "nxw.macMenu"
const address = "ws://127.0.0.1:49735"
type Status = "off" | "connecting" | "offline" | "invalid" | "ready"

export function useMacMenu(device: Device, visible: boolean) {
  const [code, pair] = useState(() => (onMac ? (localStorage.getItem(storage) ?? "") : ""))
  const [status, setStatus] = useState<Status>("off")
  const [link, setLink] = useState<WebSocket | null>(null)
  const state = code ? JSON.stringify(menuState(device, visible)) : ""
  const command = useEffectEvent((text: string) => dispatchMenu(device, visible, text))

  useEffect(() => {
    if (!validCode(code)) {
      setStatus("off")
      return
    }
    let stopped = false
    let socket: WebSocket | undefined
    let retry: number | undefined
    let timeout: number | undefined
    function open() {
      if (stopped || socket || document.hidden) return
      clearTimeout(retry)
      setStatus("connecting")
      const ws = new WebSocket(address, "nxw-v1")
      socket = ws
      const nonce = crypto.randomUUID().replaceAll("-", "")
      let stage: "hello" | "checking" | "verified" | "ready" | "invalid" = "hello"
      timeout = window.setTimeout(() => ws.close(), 6000)
      ws.onopen = () => ws.send(nonce)
      ws.onmessage = async ({ data }) => {
        if (stopped || ws !== socket || typeof data !== "string") return
        if (stage === "ready") return command(data)
        if (stage === "verified" && data === "ready") {
          clearTimeout(timeout)
          stage = "ready"
          localStorage.setItem(storage, code)
          setStatus("ready")
          setLink(ws)
          return
        }
        try {
          if (stage === "hello" && data.length < 100) {
            stage = "checking"
            const [server, signature] = data.split(" ")
            const challenge = nonce + server
            if (validCode(server) && signature === (await proof(code, "menu:" + challenge))) {
              const reply = await proof(code, "web:" + challenge)
              if (stopped || socket !== ws || ws.readyState !== WebSocket.OPEN) return
              stage = "verified"
              ws.send(reply)
              return
            }
          }
        } catch {
          /* Fail closed if Web Crypto is unavailable. */
        }
        stage = "invalid"
        ws.close()
      }
      ws.onclose = () => {
        if (stopped || socket !== ws) return
        clearTimeout(timeout)
        setLink(null)
        socket = undefined
        setStatus(stage === "invalid" ? "invalid" : "offline")
        if (stage !== "invalid") retry = window.setTimeout(open, 12000)
      }
    }
    function close() {
      clearTimeout(timeout)
      clearTimeout(retry)
      socket?.close()
      socket = undefined
      setLink(null)
    }
    open()
    window.addEventListener("pagehide", close)
    window.addEventListener("pageshow", open)
    document.addEventListener("visibilitychange", open)
    return () => {
      stopped = true
      window.removeEventListener("pagehide", close)
      window.removeEventListener("pageshow", open)
      document.removeEventListener("visibilitychange", open)
      close()
    }
  }, [code])

  useEffect(() => {
    if (link?.readyState === WebSocket.OPEN && state) link.send(state)
  }, [state, link])

  function forget() {
    localStorage.removeItem(storage)
    pair("")
  }
  return { status, pair, forget }
}
export type MacMenu = ReturnType<typeof useMacMenu>
