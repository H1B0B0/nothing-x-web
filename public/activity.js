// Process the input on the audio thread, even while the app is minimized.
// Only send activity transitions to the UI. No audio output or recording.
class Activity extends AudioWorkletProcessor {
  lastSound = -Infinity
  active = null
  process(inputs) {
    const samples = inputs[0]?.[0]
    if (!samples?.length) return true
    for (let i = 0; i < samples.length; i++) {
      if (Math.abs(samples[i]) > 0.0008) {
        this.lastSound = currentTime
        break
      }
    }
    const active = currentTime - this.lastSound < 0.35
    if (active !== this.active) {
      this.active = active
      this.port.postMessage(active)
    }
    return true
  }
}
registerProcessor("ear-activity", Activity)
