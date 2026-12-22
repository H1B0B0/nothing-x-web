import AppKit

final class Menu: NSObject, NSApplicationDelegate, NSMenuDelegate {
  private let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
  private let bridge = Bridge()
  private let meter = Meter()
  private var device: DeviceState?
  private var failed = false
  private var indicator = MicIndicator.unavailable
  private var previousSymbol = ""
  private let micLabel = NSMenuItem(title: "", action: nil, keyEquivalent: "")

  func applicationDidFinishLaunching(_ notification: Notification) {
    let menu = NSMenu()
    menu.delegate = self
    menu.autoenablesItems = false
    item.menu = menu
    micLabel.isEnabled = false
    bridge.failure = {
      self.failed = true
      self.refresh()
    }
    bridge.update = { state in
      if state?.id != self.device?.id || state?.canMonitor != true { self.meter.stop() }
      self.device = state
      self.refresh()
    }
    do { try bridge.start() } catch { failed = true }
    refresh()
    let timer = Timer(timeInterval: 0.2, repeats: true) { [weak self] _ in self?.refresh() }
    RunLoop.main.add(timer, forMode: .common)
    NSWorkspace.shared.notificationCenter.addObserver(
      self, selector: #selector(sleeping(_:)), name: NSWorkspace.willSleepNotification, object: nil)
  }

  @objc private func sleeping(_ note: Notification) { meter.stop() }

  private func refresh() {
    let watch = device?.canMonitor == true
    indicator = watch ? meter.indicator() : .unavailable
    let symbol = failed ? "exclamationmark.triangle" : indicator.symbol
    if symbol != previousSymbol {
      let image = NSImage(systemSymbolName: symbol, accessibilityDescription: "Nothing X Menu")
      image?.isTemplate = true
      item.button?.image = image
      previousSymbol = symbol
    }
    if micLabel.title != indicator.label { micLabel.title = indicator.label }
    item.button?.toolTip = watch ? indicator.label : device?.name ?? "Nothing X Menu"
  }

  func menuNeedsUpdate(_ menu: NSMenu) {
    menu.removeAllItems()
    func row(_ title: String, _ symbol: String, _ action: String? = nil, checked: Bool = false) {
      let entry = NSMenuItem(title: title, action: #selector(choose(_:)), keyEquivalent: "")
      entry.image = NSImage(systemSymbolName: symbol, accessibilityDescription: nil)
      entry.representedObject = action
      entry.target = self
      entry.isEnabled = action != nil
      entry.state = checked ? .on : .off
      menu.addItem(entry)
    }
    if let d = device, d.id > 0 {
      row(d.name ?? "Nothing X Web", "headphones")
      if let battery = d.battery, !battery.isEmpty { row(battery, "battery.75") }
      menu.addItem(.separator())
      let prefix = String(d.id) + " "
      if let mode = d.anc {
        row("Réduction du bruit", "waveform", prefix + "1", checked: mode < 5)
        row("Transparence", "ear", prefix + "7", checked: mode == 7)
        row("Désactivé", "circle.slash", prefix + "5", checked: mode == 5)
        menu.addItem(.separator())
      }
      if let mic = d.mic {
        row("Super Mic", "mic", prefix + "mic", checked: mic)
        if mic, let walkie = d.walkie {
          row("Talkie-walkie", "radio", prefix + "walkie", checked: walkie)
        }
        if d.canMonitor {
          menu.addItem(micLabel)
          if let note = meter.note { row(note, "info.circle") }
          row(
            meter.requested ? "Arrêter le suivi audio" : "Suivre l’activité en appel (30 min)",
            "waveform.circle", prefix + "meter")
        }
        menu.addItem(.separator())
      }
      row("Actualiser", "arrow.clockwise", prefix + "refresh")
    } else {
      row(
        failed
          ? "Port local indisponible"
          : device == nil ? "En attente de Nothing X Web" : "Sélectionne un appareil audio",
        "headphones")
    }
    row("Ouvrir Nothing X Web", "arrow.up.right.square", "open")
    menu.addItem(.separator())
    if !failed {
      row("Copier le code d’association", "doc.on.doc", "copy")
      row("Renouveler le code", "key", "reset")
    }
    row("Quitter", "power", "quit")
  }

  @objc private func choose(_ sender: NSMenuItem) {
    guard let action = sender.representedObject as? String else { return }
    switch action {
    case "quit":
      meter.stop()
      NSApp.terminate(nil)
    case "copy":
      NSPasteboard.general.clearContents()
      NSPasteboard.general.setString(bridge.code, forType: .string)
    case "reset": bridge.reset()
    case "open":
      if let app = NSWorkspace.shared.runningApplications.first(where: {
        $0.localizedName == "Nothing X Web" || $0.localizedName == "Nothing X"
      }) {
        app.activate(options: [])
      } else {
        NSWorkspace.shared.open(URL(string: "https://nothing-x.com/#settings")!)
      }
    default:
      guard let d = device, action.hasPrefix(String(d.id) + " ") else { return }
      if action.hasSuffix(" meter") {
        guard d.canMonitor else { return }
        if meter.requested { meter.stop() } else { meter.start() }
        refresh()
      } else {
        bridge.command(action)
      }
    }
  }
}

let app = NSApplication.shared
let menu = Menu()
app.setActivationPolicy(.accessory)
app.delegate = menu
app.run()
