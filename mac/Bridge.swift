import CryptoKit
import Foundation
import Network

private func nonce() -> String {
  UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased()
}

// A single authenticated window owns the menu. Use WebSocket frames rather than
// exposing a general-purpose HTTP endpoint. Authentication works in both directions.
final class Bridge {
  private var listener: NWListener?
  private var peer: NWConnection?
  private var pending = 0
  var update: (DeviceState?) -> Void = { _ in }
  var failure: () -> Void = {}
  private(set) var code = UserDefaults.standard.string(forKey: "menuKey") ?? nonce()

  func reset() {
    code = nonce()
    UserDefaults.standard.set(code, forKey: "menuKey")
    peer?.cancel()
    peer = nil
    update(nil)
  }

  func start() throws {
    UserDefaults.standard.set(code, forKey: "menuKey")
    let ws = NWProtocolWebSocket.Options()
    ws.autoReplyPing = true
    ws.maximumMessageSize = 1024
    ws.setClientRequestHandler(.main) { protocols, headers in
      let origins = headers.filter { $0.name.lowercased() == "origin" }.map { $0.value }
      let trusted = origins == ["https://nothing-x.com"] || origins == ["http://127.0.0.1:49372"]
      guard trusted, protocols == ["nxw-v1"] else {
        return .init(status: .reject, subprotocol: nil)
      }
      return .init(status: .accept, subprotocol: "nxw-v1")
    }
    let parameters = NWParameters.tcp
    parameters.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: 49735)
    parameters.defaultProtocolStack.applicationProtocols.insert(ws, at: 0)
    let server = try NWListener(using: parameters)
    listener = server
    server.stateUpdateHandler = { [weak self] state in
      if case .failed = state { self?.failure() }
    }
    server.newConnectionHandler = { [weak self] in self?.accept($0) }
    server.start(queue: .main)
  }

  private func accept(_ client: NWConnection) {
    guard peer == nil, pending < 4 else {
      client.cancel()
      return
    }
    pending += 1
    client.stateUpdateHandler = { [weak self, weak client] state in
      guard let self, let client else { return }
      switch state {
      case .failed, .waiting: client.cancel()
      case .cancelled:
        self.pending -= 1
        if self.peer === client {
          self.peer = nil
          self.update(nil)
        }
      default: break
      }
    }
    client.start(queue: .main)
    DispatchQueue.main.asyncAfter(deadline: .now() + 8) { [weak self] in
      if self?.peer !== client { client.cancel() }
    }
    receive(client) { text in
      guard text.utf8.count == 32, text.allSatisfy({ $0.isHexDigit }) else {
        client.cancel()
        return
      }
      let salt = nonce()
      let challenge = text + salt
      let secret = self.code
      let key = SymmetricKey(data: Data(secret.utf8))
      let mac = HMAC<SHA256>.authenticationCode(for: Data(("menu:" + challenge).utf8), using: key)
      self.send(salt + " " + Data(mac).base64EncodedString(), to: client)
      self.receive(client) { reply in
        guard self.code == secret, self.peer == nil, let proof = Data(base64Encoded: reply),
          HMAC<SHA256>.isValidAuthenticationCode(
            proof, authenticating: Data(("web:" + challenge).utf8), using: key)
        else {
          client.cancel()
          return
        }
        self.peer = client
        self.send("ready", to: client)
        self.readState(client)
      }
    }
  }

  private func readState(_ client: NWConnection) {
    receive(client) { message in
      guard self.peer === client,
        let device = try? JSONDecoder().decode(DeviceState.self, from: Data(message.utf8))
      else {
        client.cancel()
        return
      }
      self.update(device)
      self.readState(client)
    }
  }

  private func receive(_ client: NWConnection, _ completion: @escaping (String) -> Void) {
    client.receiveMessage { data, context, _, error in
      let metadata =
        context?.protocolMetadata(definition: NWProtocolWebSocket.definition)
        as? NWProtocolWebSocket.Metadata
      guard error == nil, metadata?.opcode == .text, let data,
        let text = String(data: data, encoding: .utf8)
      else {
        client.cancel()
        return
      }
      completion(text)
    }
  }

  private func send(_ text: String, to client: NWConnection) {
    let context = NWConnection.ContentContext(
      identifier: "nxw", metadata: [NWProtocolWebSocket.Metadata(opcode: .text)])
    client.send(
      content: Data(text.utf8), contentContext: context, isComplete: true,
      completion: .contentProcessed { error in
        if error != nil { client.cancel() }
      })
  }

  func command(_ text: String) {
    if let peer { send(text, to: peer) }
  }
}
