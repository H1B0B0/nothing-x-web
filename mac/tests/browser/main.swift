import Foundation

// Run the actual listener without opening a GUI or touching a microphone in CI.
let bridge = Bridge()
bridge.reset()
bridge.failure = { exit(1) }
var sent = false
bridge.update = { state in
  if let state, state.id > 0, state.anc == 1, !sent {
    sent = true
    bridge.command("\(state.id) 7")
  }
}
try bridge.start()
FileHandle.standardOutput.write(Data((bridge.code + "\n").utf8))
dispatchMain()
