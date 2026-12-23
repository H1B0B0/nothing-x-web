export function isEar3(label: string) {
  return /\bear\s*\(?3\b/i.test(label)
}

// Only a route change is observable. A hands-free endpoint can be present all day.
export function route(devices: MediaDeviceInfo[]) {
  return devices
    .filter(
      (d) =>
        isEar3(d.label) &&
        ((d.kind === "audioinput" && ["default", "communications"].includes(d.deviceId)) ||
          (d.kind !== "videoinput" && /hands[ -]?free|mains[ -]?libres|\bhfp\b/i.test(d.label))),
    )
    .map((d) => d.kind + d.deviceId + d.label)
    .sort()
    .join("|")
}

export type Activity =
  "waiting" | "active" | "silent" | "interrupted" | "wrongInput" | "denied" | "unavailable" | "expired"

function stop(stream: MediaStream) {
  for (const track of stream.getTracks()) track.stop()
}

export async function earInput(signal: AbortSignal, matchesLabel = isEar3) {
  const media = navigator.mediaDevices
  let devices = await media.enumerateDevices()
  signal.throwIfAborted()
  // Browser labels are redacted before the first microphone grant. Release
  // the permission stream before binding to an explicit, non-default input.
  if (!devices.some((d) => d.kind === "audioinput" && d.label)) {
    const grant = await media.getUserMedia({ audio: true })
    try {
      signal.throwIfAborted()
      devices = await media.enumerateDevices()
    } finally {
      stop(grant)
    }
  }
  signal.throwIfAborted()
  const matches = devices.filter(
    (d) =>
      d.kind === "audioinput" &&
      matchesLabel(d.label) &&
      d.deviceId &&
      !["default", "communications"].includes(d.deviceId),
  )
  if (matches.length !== 1) return
  const stream = await media.getUserMedia({
    audio: {
      deviceId: { exact: matches[0].deviceId },
      channelCount: 1,
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
  })
  if (signal.aborted || !matchesLabel(stream.getAudioTracks()[0]?.label ?? "")) {
    stop(stream)
    return
  }
  return stream
}

export function monitor(onChange: (value: Activity) => void) {
  const controller = new AbortController()
  const { signal } = controller
  let context: AudioContext | undefined
  let stream: MediaStream | undefined
  let meter: AudioWorkletNode | undefined
  const timer = window.setTimeout(() => close("expired"), 30 * 60 * 1000)
  const onHide = () => close("unavailable")
  window.addEventListener("pagehide", onHide)
  function close(reason?: Activity) {
    if (signal.aborted) return
    controller.abort()
    clearTimeout(timer)
    window.removeEventListener("pagehide", onHide)
    if (stream) stop(stream)
    meter?.port.close()
    void context?.close().catch(() => {})
    if (reason) onChange(reason)
  }
  async function start() {
    try {
      onChange("waiting")
      stream = await earInput(signal)
      if (signal.aborted) {
        if (stream) stop(stream)
        return
      }
      if (!stream) return close("wrongInput")
      const track = stream.getAudioTracks()[0]
      track.onended = () => close("unavailable")
      context = new AudioContext()
      await context.audioWorklet.addModule("/activity.js")
      if (signal.aborted) return
      meter = new AudioWorkletNode(context, "ear-activity", { numberOfOutputs: 0 })
      meter.onprocessorerror = () => close("unavailable")
      let active = false
      function report() {
        if (signal.aborted) return
        if (!isEar3(track.label) || track.readyState !== "live") return close("wrongInput")
        onChange(
          track.muted || context?.state !== "running" ? "interrupted" : active ? "active" : "silent",
        )
      }
      meter.port.onmessage = ({ data }) => {
        active = data === true
        report()
      }
      track.onmute = track.onunmute = report
      context.onstatechange = report
      context.createMediaStreamSource(stream).connect(meter)
      await context.resume()
    } catch (e) {
      close(e instanceof DOMException && e.name === "NotAllowedError" ? "denied" : "unavailable")
    }
  }
  void start()
  return () => close()
}
