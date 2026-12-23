import { records, type RecordKind } from "../watchData.ts"
import type { WatchModel } from "../watchModels.ts"
import { activity } from "./measurements.ts"

export function localRecords(id: WatchModel["id"], kind: RecordKind, data: DataView) {
  if (kind !== "activity") {
    // Files have no opcode. Keep the unambiguous five-byte resting pulse
    // layout even on models that can send a wider 00DA over Bluetooth.
    const result = records(kind, data)
    if (result.kind === "activity") throw Error()
    return result
  }
  if (!data.byteLength || data.byteLength > 512000 || data.byteLength % 32) throw Error()
  const days = new Map<number, ReturnType<typeof activity>>()
  for (let i = 0; i < data.byteLength; i += 32) {
    const sample = activity(id, new DataView(data.buffer, data.byteOffset + i, 32))
    const day = new Date(sample.start * 1000).setHours(0, 0, 0, 0)
    const previous = days.get(day)
    // 0056 is a cumulative counter. A later watch restart can lower it.
    if (!previous || sample.start > previous.start) days.set(day, sample)
  }
  return { kind, days: [...days.values()].sort((a, b) => b.start - a.start) } as const
}
