import { hasStandby, standbyMinutes, speakerBassSteps } from "../../src/device/settings.ts"
import { boundaries } from "./boundaries.mjs"
import { positions } from "../../src/device/finder.ts"
import { dialSizes } from "../../src/device/dial.ts"
// Feed this script the output of inventory.py. No Android binaries are needed at runtime.
import { readFileSync, writeFileSync } from "node:fs"
import { devices, profile, revisions } from "../../src/device/models.ts"
import { watchModels } from "../../src/device/watchModels.ts"
import { audioOptions, nightDelays } from "../../src/device/audioOptions.ts"
import { variant, hardware as revision } from "../../src/device/variants.ts"

const inventory = JSON.parse(readFileSync(process.argv[2], "utf8"))
const flags = new Set()
const hardware = []
let slots = 0,
  linked = 0,
  partial = 0,
  unsupported = 0
for (const [id, row] of Object.entries(inventory)) {
  const watch = watchModels.find((m) => m.id === id)
  const base = Object.entries(revisions).find(([, other]) => other === id)?.[0] ?? id
  const name = watch?.name ?? devices[base]
  if (!name) throw Error("Missing model " + id)
  for (const sku of row.ids) {
    if (
      watch
        ? !sku.startsWith(watch.code) || !watch.finishes[sku.slice(-2)]
        : variant(sku)?.model !== base || !revision(base, sku).split(" / ").includes(id)
    )
      throw Error("Missing identifier " + sku)
  }
  const labels = [...new Set(row.rules.flatMap((r) => Object.keys(r.capabilities)))].sort()
  labels.forEach((k) => flags.add(k))
  const buttons = new Set(row.rules.flatMap((r) => Object.keys(r.buttons)))
  slots += buttons.size
  const operations = new Set(
    row.rules.flatMap((r) =>
      Object.entries(r.buttons).flatMap(([slot, actions]) => actions.map((op) => slot + "." + op)),
    ),
  )
  const unmatched = [...operations].filter((key) => {
    const [side, button, gesture, action] = key.split(".").map(Number)
    const config = row.rules.find((r) => r.buttons[[side, button, gesture].join(".")]?.includes(action))
    const version = config?.limits?.minFirmware?.replaceAll("*", "1")
    return !profile(base, version).controls.some(
      (c) => c.side === side && c.button === button && c.slots[gesture]?.includes(action),
    )
  })
  const implemented = new Set(),
    subset = new Set()
  if (watch) {
    const rule = row.rules.find((r) => r.parameters.dialWidth)
    const size = dialSizes[id]
    if (
      !size ||
      size.width !== rule?.parameters.dialWidth ||
      size.height !== rule.parameters.dialHeight ||
      size.thumbWidth !== rule.parameters.dialThumbWidth ||
      size.thumbHeight !== rule.parameters.dialThumbHeight ||
      size.protocol !== rule.protocols.dialProtocol
    )
      throw Error("Unexpected dial dimensions for " + id)
    // All owner-session controls remain conditional pending hardware checks.
    for (const key of [
      "dial",
      "dnd",
      "frequentContacts",
      "healthInfo",
      "weatherUpdate",
      "activeScore",
      "trainingLoad",
      "exerciseReport",
      "heartRate",
      "sleep",
      "bloodOxygen",
      "alarms",
      "callReminder",
      "commonSports",
      "findDevice",
      "goal",
      "healthMonitoring",
      "healthReminder",
      "hour24",
      "length",
      "musicPlayback",
      "temperature",
      "wakeOn",
      "weight",
      "todayActivities",
      "stress",
    ])
      subset.add(key)
    if (rule.protocols.quickReplyProtocol === 1) subset.add("quickReply")
    if (id === "D398" || id === "D399")
      for (const key of ["widgets", "reminder", "worldClock", "cycles"]) subset.add(key)
    if (id === "D399")
      for (const key of [
        "cyclesSwitch",
        "aiCrownShortcut",
        "quickGestures",
        "dndScheduled",
        "aiCoach",
        "sleepAdvance",
        "healthInterval",
        "heartRateInterval",
      ])
        subset.add(key)
    if ([1, 2].includes(rule.protocols.appNotificationProtocol)) {
      subset.add("appNotification")
      subset.add("notification")
    }
  }
  if (!watch) {
    const p = profile(base)
    const keys = audioOptions(base).map((o) => o.key)
    if (positions(base).length) implemented.add("findDevice")
    const matchesLevels = row.rules.every((r) => {
      const version = (r.limits.minFirmware || r.limits.maxFirmware)?.replaceAll("*", "1")
      const { anc, levels, passThrough } = profile(base, version)
      const mask = anc ? levels.reduce((bits, n) => bits | (1 << (n - 1)), passThrough ? 48 : 32) : 0
      return mask === (r.capabilities.ancLevel ?? 0)
    })
    if (!matchesLevels) throw Error("ANC mask mismatch " + id)
    if (p.anc) implemented.add("ancLevel")
    if (base === "B157" && profile(base, "1.0.2.0").anc) {
      implemented.add("ancLevel")
      subset.add("noiseReduction")
    }
    for (const rule of row.rules) {
      const ids = [...p.presetIds, ...(p.customMode ? [p.customMode] : [])]
      const bits = rule.parameters.diracOpteo ? [7, 0, 1, 2, 3, 4, 5, 6, 8] : [0, 1, 2, 3, 5, 6, 7]
      const mask = rule.parameters.diracOpteo || rule.capabilities.eq
      if (mask && bits.reduce((n, id, i) => n + (ids.includes(id) ? 1 << i : 0), 0) !== mask)
        throw Error("EQ mask mismatch " + id)
    }
    if (p.presetIds.length && p.eqRead === 0xc01f) implemented.add("eq")
    if (hasStandby(base) && [30, 60, 120, 180, 240].every((n) => standbyMinutes.includes(n)))
      implemented.add("powerOffTime")
    if (base === "B190") subset.add("recording")
    if (p.essentialStores) subset.add("isEssentialNote")
    if (p.speaker) {
      for (const key of ["supportPartyMode", "supportStereMode"]) subset.add(key)
      if (speakerBassSteps.join() === "2,4,6,8,10") implemented.add("ultraBass")
    }
    if (base === "B192") subset.add("supportAuracast")
    if (base === "B174" && audioOptions(base, "1.0.1.27").some((o) => o.key === "adapterVolume"))
      implemented.add("adapterVolume")
    if (p.customMode) implemented.add("customEQ")
    if (keys.includes("advanced")) subset.add("supportExplore")
    if (p.dual) implemented.add("dualConnection")
    if (p.bassSteps) implemented.add("ultraBass")
    if (p.inEar) implemented.add("earDetection")
    if (!p.readOnly) subset.add("selfCheckTool")
    if (p.fitTest) implemented.add("earTipFitTest")
    if (p.superMic) for (const k of ["superMic", "walkieTalkieMode"]) implemented.add(k)
    if (p.controls.length) subset.add("controls")
    if (p.caseSlots[10]) {
      subset.add("clipSmartDial")
      subset.add("smartKnob")
    }
    if (p.controls.some((g) => g.button === 10)) subset.add("magicButton")
    if (p.eqRead === 0xc050) subset.add("diracOpteoSupport")
    const map = {
      voice: "superMic",
      transparency: "callTransparency",
      ancProfile: "personalizedAnc",
      endurance: "longPowerMode",
      leakage: "supportLeakageProtection",
      codec: "highQualityAudio",
      spatial: "spatialAudio",
      advanced: "advancedEq",
      studio: "supportStudio",
      precision: "supportMiddleEq",
      night: "supportSoundMode",
      moreVolume: "supportMoreVolumeMode",
    }
    for (const k of keys) {
      if (k === "soundProfile") subset.add(["B155", "B171"].includes(base) ? "mimi" : "audiodo")
      else if (p.speaker && ((k === "night" && nightDelays.includes(720)) || k === "spatial"))
        implemented.add(map[k])
      else if (["advanced", "studio", "spatial", "ancProfile", "precision", "night"].includes(k))
        subset.add(map[k])
      else implemented.add(map[k])
    }
  }
  const controls = labels.filter((k) => implemented.has(k)),
    limited = labels.filter((k) => subset.has(k))
  const missing = labels.filter((k) => !subset.has(k) && !implemented.has(k))
  if (controls.length + limited.length + missing.length !== labels.length)
    throw Error("Overlapping fields for " + id)
  linked += controls.length
  partial += limited.length
  unsupported += missing.length
  hardware.push({
    name,
    id,
    base,
    ids: row.ids,
    code: row.watchCode,
    controls,
    limited,
    missing,
    buttons: buttons.size,
    operations: operations.size,
    unmatched,
    rules: row.rules.length,
  })
}
const count = hardware.length
const skuCount = new Set(hardware.flatMap((d) => d.ids)).size
const distinct = new Set(hardware.map((d) => d.name)).size
const operationCount = hardware.reduce((sum, d) => sum + d.operations, 0)
const gaps = hardware.reduce((sum, d) => sum + d.unmatched.length, 0)
const stats = {
  operationCount,
  gaps,
  distinct,
  count,
  skuCount,
  flags: flags.size,
  slots,
  linked,
  partial,
  unsupported,
}
const gapsByArea = boundaries(hardware)
const output = [
  "# Nothing X 3.10.7 compatibility inventory",
  "",
  `The Android tables contain **${distinct} product names** across **${count} hardware references** and ${skuCount} unique product IDs. ID 97EF75 is listed under B198 globally and B186 in China. Both describe the yellow Headphone (a). The web catalogue also retains B195 and B197 from Ear (web). Those two revisions are outside this comparison.`,
  "",
  `Across ${hardware.reduce((sum, d) => sum + d.rules, 0)} configuration records, the audit counts ${flags.size} distinct capability fields and ${slots} model and button combinations. Each combination uses a device, button and gesture tuple. Left and right configurations can share a template.`,
  "",
  `Of ${linked + partial + unsupported} model and capability pairs, ${linked} have a corresponding control in the PWA, ${partial} have partial coverage and ${unsupported} have no matching control. These are static code mappings. They do not measure feature parity or hardware test results.`,
  "",
  "A field counts once per hardware reference if any configuration enables it. A capability can depend on region, version, phone or a paired service. Missing fields are unknown. Battery, device information and latency are common examples of controls that can work without a positive flag. The watch dashboard reads standard Bluetooth data separately from the private watch functions listed here.",
  "",
  "Watch controls are experimental. The optional CMF session requires a successful handshake and a valid battery reply. Watch Pro 2 offers [first pairing](watch-pairing.md). Other models need an existing owner key. All watch controls count as partial, including the GPX reader and local photo editor. Music controls apply only to the local player. The PWA can send its own battery alerts. User-selected calendar events become one-time reminders on D398 and D399. The separate watch calendar is still unavailable. Weight covers local input conversion only. Coaching covers the number of entries in a compatible course packet. D399 uses a separate schedule for Do Not Disturb. See the [watch settings](planner-v7.md), [crown and alerts](watch-v8.md) and [health controls](history-v8.md) for wire formats and limits.",
  "",
  "## Remaining work by area",
  "",
  "This table includes every partial or missing pair once. Each device section below lists the exact fields in each category.",
  "",
  "| Area | Pairs | Remaining dependency | Fields |",
  "| --- | ---: | --- | --- |",
  ...gapsByArea.map((g) => `| ${g.name} | ${g.pairs} | ${g.reason} | ${g.fields.join(", ")} |`),
  "",
  "## Gesture audit",
  "",
  `Of ${operationCount} distinct hardware, device, button, gesture and operation combinations, ${operationCount - gaps} are in the web allowlists. This compares numbers only. The inventory excludes platform-specific options, non-customisable operations and negative menu IDs. A match does not establish that the call context or a dependent service is implemented.`,
  "",
  "Case controls on B172, B187 and B189 have separate button identifiers for media (1) and calls (9). The Android field callControlsButton disambiguates them. Ear (stick) noise gestures are gated by version.",
  ...(gaps ? ["Unmatched tuples follow device.button.gesture.operation."] : []),
  "",
  ...hardware.filter((d) => d.unmatched.length).map((d) => `- **${d.id}** ${d.unmatched.join(", ")}`),
  "",
  "## Product IDs",
  "",
  "| Device | Hardware | Web profile | IDs in global and China tables | Rules | Gesture slots |",
  "| --- | --- | --- | --- | ---: | ---: |",
  ...hardware.map(
    (d) =>
      `| ${d.name} | ${d.id} | ${d.base} | ${d.ids.join(", ") || "No SKU in this snapshot"}${d.code ? " (watch code " + d.code + ")" : ""} | ${d.rules} | ${d.buttons} |`,
  ),
  "",
  "## Feature coverage",
  "",
  "Partial includes existing hearing profiles without a calibration wizard, presets without an editor, a subset of modes or gestures, and read-only state. The original field names make the comparison reproducible.",
  "",
  ...hardware.flatMap((d) => [
    `### ${d.name} · ${d.id}`,
    "",
    ...[
      [d.controls, "Mapped"],
      [d.limited, "Partial"],
      [d.missing, "Missing"],
    ].map(([fields, name]) => `- **${name} (${fields.length})** ${fields.join(", ") || "—"}`),
    "",
  ]),
]
const path = "docs/research/coverage.md"
const report = output.join("\n")
if (process.argv[3] === "--check") {
  if (readFileSync(path, "utf8").replaceAll("\r\n", "\n") !== report)
    throw Error("Compatibility matrix differs from the implementation. Regenerate and review " + path)
} else {
  writeFileSync(path, report)
  if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify({ hardware, stats, gapsByArea }))
}
console.log(stats)
