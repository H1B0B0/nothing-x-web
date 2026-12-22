import AVFoundation
import CoreAudio
import Foundation

// Only inspect the macOS mute control of the same input as AVFoundation.
// This flag does not reflect Discord, Teams or the case's physical gate.
private func inputMuted(_ uid: String) -> Bool {
  var address = AudioObjectPropertyAddress(
    mSelector: kAudioHardwarePropertyDefaultInputDevice,
    mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
  var device = AudioDeviceID(0)
  var size = UInt32(MemoryLayout<AudioDeviceID>.size)
  guard
    AudioObjectGetPropertyData(
      AudioObjectID(kAudioObjectSystemObject), &address, 0, nil, &size, &device) == noErr
  else { return false }
  address.mSelector = kAudioDevicePropertyDeviceUID
  var deviceUID: Unmanaged<CFString>?
  size = UInt32(MemoryLayout.size(ofValue: deviceUID))
  guard AudioObjectGetPropertyData(device, &address, 0, nil, &size, &deviceUID) == noErr,
    let deviceUID, deviceUID.takeRetainedValue() as String == uid
  else { return false }
  address.mSelector = kAudioDevicePropertyMute
  address.mScope = kAudioDevicePropertyScopeInput
  var flag: UInt32 = 0
  size = UInt32(MemoryLayout<UInt32>.size)
  return AudioObjectGetPropertyData(device, &address, 0, nil, &size, &flag) == noErr && flag == 1
}

final class Meter: NSObject, AVCaptureAudioDataOutputSampleBufferDelegate {
  private let queue = DispatchQueue(label: "com.nothing-x.menu.meter")
  private var capture: AVCaptureSession?
  private var input: AVCaptureDevice?
  private var expires = Date.distantPast
  private var lastSound: TimeInterval?
  private var lastSample: TimeInterval?
  private var generation = 0
  private(set) var requested = false
  private(set) var note: String?

  private var ear: AVCaptureDevice? {
    guard let device = AVCaptureDevice.default(for: .audio) else { return nil }
    let name = device.localizedName.lowercased().filter { $0.isLetter || $0.isNumber }
    return name.contains("ear3") && !name.contains("ear3a") ? device : nil
  }

  func start() {
    guard let target = ear else {
      note = "Sélectionne Ear (3) comme entrée du Mac"
      return
    }
    let current = generation
    requested = true
    note = nil
    AVCaptureDevice.requestAccess(for: .audio) { granted in
      DispatchQueue.main.async {
        guard current == self.generation else { return }
        guard granted else {
          self.stop("Accès micro refusé par macOS")
          return
        }
        guard target.uniqueID == self.ear?.uniqueID else {
          self.stop("Entrée audio modifiée")
          return
        }
        let session = AVCaptureSession()
        let output = AVCaptureAudioDataOutput()
        guard let source = try? AVCaptureDeviceInput(device: target), session.canAddInput(source)
        else {
          self.stop("Entrée Ear (3) indisponible")
          return
        }
        session.addInput(source)
        guard session.canAddOutput(output) else {
          self.stop("Mesure indisponible")
          return
        }
        output.setSampleBufferDelegate(self, queue: .main)
        session.addOutput(output)
        self.input = target
        self.capture = session
        self.expires = Date().addingTimeInterval(30 * 60)
        self.queue.async { session.startRunning() }
      }
    }
  }

  func stop(_ message: String? = nil) {
    generation += 1
    if let session = capture { queue.async { session.stopRunning() } }
    capture = nil
    input = nil
    lastSound = nil
    lastSample = nil
    requested = false
    note = message
  }

  func captureOutput(
    _ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer,
    from connection: AVCaptureConnection
  ) {
    guard capture?.outputs.first === output, let channel = connection.audioChannels.first else {
      return
    }
    // Never read or retain the audio buffer. Use only AVFoundation's power meter.
    let now = ProcessInfo.processInfo.systemUptime
    lastSample = now
    if channel.averagePowerLevel > -62 { lastSound = now }
  }

  func indicator() -> MicIndicator {
    let target = ear
    if let input, !input.isConnected || input.uniqueID != target?.uniqueID || Date() >= expires {
      stop("Suivi terminé")
    }
    return MicIndicator.read(
      muted: target.map { inputMuted($0.uniqueID) } ?? false,
      metering: requested, lastSample: lastSample, lastSound: lastSound,
      now: ProcessInfo.processInfo.systemUptime)
  }
}
