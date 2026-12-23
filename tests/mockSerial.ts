import type { Page } from "@playwright/test"

// Model the short, unchecksummed replies with the request ID echoed by Ear (3).
export async function mockSerial(page: Page, initial = true, initialEq = 0) {
  const setup = ({ initial, initialEq }: { initial: boolean; initialEq: number }) => {
    const serial = {
      requestPort: async (options: SerialPortRequestOptions) => {
        if (!options.filters?.length) throw Error("Missing Bluetooth filter")
        let input: ReadableStreamDefaultController<Uint8Array>
        let batteryId = 1
        let ringing = 0
        let batteryReads = 0
        let firmwareReads = 0
        let anc = 1
        let eq = initialEq
        let bass = [0, 0]
        let mic = 0
        let walkie = 0
        let connected = 0
        let reads = 0
        function reply(command: number, id: number, data: number[]) {
          input.enqueue(
            Uint8Array.of(
              0x55,
              0x40,
              1,
              command & 255,
              (command >> 8) & 127,
              data.length,
              0,
              id,
              ...data,
            ),
          )
        }
        const battery = () => reply(0xc007, batteryId, [3, 2, 79, 3, 83, 4, 45])
        const port = Object.assign(new EventTarget(), {
          open: async () => {},
          close: async () => {},
          readable: new ReadableStream<Uint8Array>({
            start(controller) {
              input = controller
            },
          }),
          writable: new WritableStream<Uint8Array>({
            write(bytes) {
              const command = bytes[3] + bytes[4] * 256
              const id = bytes[7]
              switch (command) {
                case 0xf002:
                  ringing = bytes[9] ? bytes[8] : 0
                  document.body.dataset.ring = String(ringing)
                  break
                case 0xc002:
                  return reply(command, id, [2, 2, +(ringing === 2), 3, +(ringing === 3)])
                case 0xc05c:
                  document.body.dataset.caseVersionBytes = String(bytes[5])
                  return reply(command, id, [1, 0, 3, 21, 1, 0, 2, 8])
                case 0xc042:
                  document.body.dataset.firmwareReads = String(++firmwareReads)
                  break
                case 0xc007:
                  document.body.dataset.batteryReads = String(++batteryReads)
                  batteryId = id
                  if (initial) battery()
                  return
                case 0xc01e:
                  return reply(command, id, [1, anc, 0])
                case 0xc01f:
                  return reply(command, id, [eq])
                case 0xf010:
                  eq = bytes[8]
                  document.body.dataset.eq = String(eq)
                  break
                case 0xc027:
                  return reply(command, id, [1])
                case 0xc028: {
                  document.body.dataset.sources = String(++reads)
                  const host = (flags: number, n: number, name: string) => {
                    const data = [...new TextEncoder().encode(name)]
                    return [flags, 10, 20, 30, 40, 50, n, data.length, ...data]
                  }
                  return reply(
                    command,
                    id,
                    bytes[8] === 0
                      ? [1, 1, 2, ...host(17, 1, "Ordinateur"), ...host(connected, 2, "Téléphone")]
                      : [1, 1, 0],
                  )
                }
                case 0xf01b:
                  if (bytes[14] !== 2) throw Error("wrong peer")
                  connected = bytes[8]
                  document.body.dataset.peer = String(connected)
                  break
                case 0xc04e:
                  return reply(command, id, bass)
                case 0xf051:
                  bass = [bytes[8], bytes[9]]
                  document.body.dataset.bass = bass.join(",")
                  break
                case 0xc05e:
                  return reply(command, id, [mic])
                case 0xc060:
                  return reply(command, id, [walkie])
                case 0xf00f:
                  anc = bytes[9]
                  break
                case 0xf05f:
                  mic = bytes[8]
                  break
                case 0xf061:
                  if (mic) walkie = bytes[8]
                  break
              }
              reply(command, id, [])
            },
          }),
        })
        window.addEventListener("battery-test", battery)
        window.addEventListener("drop-test", () => port.dispatchEvent(new Event("disconnect")))
        return port
      },
    }
    Object.defineProperty(navigator, "serial", { value: serial })
  }
  await page.addInitScript(setup, { initial, initialEq })
  await page.goto("/")
}
