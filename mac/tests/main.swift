import Foundation

let active = try JSONDecoder().decode(
  DeviceState.self, from: Data(#"{"id":2,"name":"Ear (3)","mic":true,"walkie":true}"#.utf8))
precondition(active.canMonitor)
let gone = try JSONDecoder().decode(DeviceState.self, from: Data(#"{"id":0}"#.utf8))
precondition(!gone.canMonitor)
func read(_ muted: Bool = false, metering: Bool = true, sample: Double? = 10, sound: Double? = nil)
  -> MicIndicator
{
  MicIndicator.read(muted: muted, metering: metering, lastSample: sample, lastSound: sound, now: 10)
}
precondition(read(true, sound: 10) == .muted)
precondition(read(false, metering: false) == .unavailable)
precondition(read(sample: nil) == .waiting)
precondition(read(sample: 5) == .waiting)
precondition(read(sound: 9.9) == .active)
precondition(read(sound: 9.5) == .quiet)
precondition(read() == .quiet)
print("Menu state and microphone checks passed")
