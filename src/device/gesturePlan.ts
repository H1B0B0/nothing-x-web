import { profile, stickNoiseReduction, type ControlGroup, type Model } from "./models.ts"
import type { Gesture } from "./settings.ts"

// Android ear_white_list.defaultControl stores one count followed by 4-byte
// records. Only use defaults also present in the model's editable slots.
export function defaultAction(
  model: Model,
  firmware: string | undefined,
  { side, button }: ControlGroup,
  type: number,
) {
  if (["B195", "B197", "B191"].includes(model)) return
  if (side === 7) return 28
  if (side === 6) {
    if (button === 10) return type === 1 ? 11 : 1
    if (button === 5) return 35
    return type === 2 ? 9 : type === 3 ? 8 : 22
  }
  if (side === 4) return model === "B173" ? 11 : 1
  if (model === "B181") return type === 3 ? 8 : 10
  if (type === 2) return 9
  if (type === 3) return 8
  if (type === 9 || type === 11) return model === "B190" ? 37 : 1
  if (type !== 7) return
  if (model === "B157") {
    if (stickNoiseReduction(firmware)) return 10
    if (!/^\d+\.\d+\.1\.\d+$/.test(firmware ?? "")) return
  }
  if (["B157", "B174", "B189"].includes(model)) return side === 2 ? 19 : 18
  return 22
}

export function sameSlot(g: Gesture, h: Gesture) {
  return g.side === h.side && g.common === h.common && g.type === h.type
}

export function sameControls(a: Gesture[], b: Gesture[] | undefined) {
  return (
    !!b &&
    a.length === b.length &&
    a.every((g) => b.some((h) => sameSlot(g, h) && g.action === h.action))
  )
}

export type GestureBatch = {
  mode: "defaults" | "mirror"
  side: number
  button: number
  before: Gesture[]
  after: Gesture[]
}

// Require a complete group and unique hardware addresses. Copying is strictly
// peer to peer and never crosses into a case or call context.
export function planGestures(
  model: Model,
  firmware: string | undefined,
  state: Gesture[] | undefined,
  side: number,
  button: number,
  mode: GestureBatch["mode"],
): GestureBatch | undefined {
  const group = profile(model, firmware).controls.find((c) => c.side === side && c.button === button)
  if (!group || !state || !["defaults", "mirror"].includes(mode)) return
  if (mode === "mirror" && side !== 2 && side !== 3) return
  const after: Gesture[] = []
  for (const key of Object.keys(group.slots)) {
    const type = Number(key)
    const allowed = group.slots[type]
    const matches = (target: number) =>
      state.filter((g) => g.side === target && g.common === button && g.type === type)
    const rows = matches(side)
    if (rows.length !== 1 || !allowed.includes(rows[0].action)) return
    let action
    if (mode === "mirror") {
      const source = matches(5 - side)
      if (source.length !== 1) return
      action = source[0].action
    } else action = defaultAction(model, firmware, group, type)
    if (action === undefined || !allowed.includes(action)) return
    if (action !== rows[0].action) after.push({ ...rows[0], action })
  }
  return { mode, side, button, before: state, after }
}

export function applyGestures(
  model: Model,
  firmware: string | undefined,
  state: Gesture[] | undefined,
  request: GestureBatch,
) {
  const plan = planGestures(model, firmware, state, request.side, request.button, request.mode)
  if (
    !plan?.after.length ||
    !sameControls(request.before, plan.before) ||
    !sameControls(request.after, plan.after)
  )
    throw Error("Configuration modifiée. Vérifiez à nouveau les gestes.")
  const payload = [plan.after.length, ...plan.after.flatMap((g) => [g.side, g.common, g.type, g.action])]
  const gestures = plan.before.map((g) => plan.after.find((h) => sameSlot(g, h)) ?? g)
  return { payload, gestures }
}
