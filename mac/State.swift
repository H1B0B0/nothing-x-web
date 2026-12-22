import Foundation

struct DeviceState: Decodable {
  let id: Int
  var name: String?
  var battery: String?
  var anc: Int?
  var mic: Bool?
  var walkie: Bool?

  var canMonitor: Bool {
    id > 0 && name == "Ear (3)" && mic == true && walkie == true
  }
}

enum MicIndicator: Equatable {
  case unavailable, muted, active, quiet, waiting

  static func read(
    muted: Bool, metering: Bool, lastSample: TimeInterval?, lastSound: TimeInterval?,
    now: TimeInterval
  ) -> Self {
    if muted { return .muted }
    guard metering else { return .unavailable }
    guard let sample = lastSample, now - sample < 1 else { return .waiting }
    if let sound = lastSound, now - sound < 0.35 { return .active }
    return .quiet
  }

  var symbol: String {
    switch self {
    case .unavailable: return "headphones"
    case .muted: return "mic.slash.fill"
    case .active: return "waveform"
    case .quiet: return "mic"
    case .waiting: return "questionmark.circle"
    }
  }

  var label: String {
    switch self {
    case .unavailable: return "TALK · état du bouton inconnu"
    case .muted: return "Micro coupé par macOS"
    case .active: return "Micro actif · son détecté"
    case .quiet: return "Silence · coupure non confirmée"
    case .waiting: return "En attente du signal audio"
    }
  }
}
