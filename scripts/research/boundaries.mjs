// A configuration field can have different prerequisites on audio and watches.
// Classify only the remaining gaps, without assuming live hardware support.
const groups = [
  [
    "Local watch files",
    "dial exerciseReport",
    "The PWA edits backgrounds and reads GPX tracks. Installing a face or retrieving a workout from the watch needs a connected transfer session.",
  ],
  [
    "Watch measurements",
    "heartRate bloodOxygen sleep stress todayActivities",
    "Pulse notifications require an exposed Heart Rate service. Additional local record readers cover decoded Watch Pro 2 data only. Private history sync is unverified.",
  ],
  [
    "Watch services",
    "aiDial aiCoach aiRecording chatGPT weatherUpdate epo",
    "The service contract, account or data provider and device transfer path are missing.",
  ],
  [
    "Phone integration",
    "appNotification notification callReminder frequentContacts calendarSync musicPlayback quickReply",
    "A browser cannot assume system notification, call, contacts, calendar or media privileges. The watch session is also missing.",
  ],
  [
    "Watch settings",
    "alarms commonSports dnd dndScheduled findDevice goal hour24 length reminder temperature wakeOn weight widgets worldClock workoutDetection quickGestures aiCrownShortcut videoDial",
    "A supported watch session and version-specific state readback are missing. Alarm and target record examples alone do not enable watch writes.",
  ],
  [
    "Private health features",
    "healthInfo healthMonitoring healthReminder activeScore cycles trainingLoad cyclesSwitch healthInterval heartRateInterval maxOxy sleepAdvance sleepMode sleepSwitch",
    "These features need a supported watch session, consent for sensitive data and verified units, history or configuration layouts.",
  ],
  [
    "Source services",
    "essentialSync recording isEssentialNote",
    "The app has separate note, recording or sync integrations. A button assignment cannot retrieve a recording or synchronise an account.",
  ],
  [
    "Audio routing",
    "supportAuracast supportPartyMode supportStereMode",
    "The serial profile cannot establish a second speaker link or a system broadcast route. Peer discovery and group control remain unverified.",
  ],
  [
    "Pairing management",
    "dualConnectionDelete",
    "The current host list supports secondary connection changes. Forgetting a device is a separate persistent operation with no verified web flow.",
  ],
  [
    "Audio protocol",
    "powerOffTime adapterVolume supportMoreVolumeMode",
    "The command association, accepted values, units or transition rules still need verification for this model.",
  ],
  [
    "Calibration",
    "transparencyModeCalibration personalizedAnc audiodo mimi",
    "Existing profiles may be selectable. The measurement and calibration procedures are missing.",
  ],
  [
    "Audio processing",
    "advancedEq diracOpteoSupport spatialAudio supportMiddleEq supportStudio supportSoundMode ultraBass noiseReduction",
    "Processing depends on mode combinations, version and response shape. Some curves and modes are read-only. Speaker boost preserves an existing strength.",
  ],
  [
    "Gesture integrations",
    "controls magicButton smartKnob clipSmartDial",
    "The web client maps configurable gesture slots. Platform actions, service integrations and fixed actions can depend on the phone.",
  ],
  [
    "Local diagnostics",
    "selfCheckTool",
    "The PWA checks live read responses. It does not enter the factory test session, collect hardware logs or upload a service report.",
  ],
  [
    "Local EQ gallery",
    "supportExplore",
    "The PWA includes original local curves and comparison. It has no connection to the official online catalogue.",
  ],
]
export function boundaries(hardware) {
  const remaining = hardware.flatMap((d) =>
    [...d.missing, ...d.limited].map((key) => ({ id: d.id, key })),
  )
  for (const { id, key } of remaining) {
    if (groups.filter(([, keys]) => keys.split(" ").includes(key)).length !== 1)
      throw Error("Unclassified gap " + id + "." + key)
  }
  return groups
    .map(([name, keys, reason]) => {
      const fields = keys.split(" ")
      const rows = remaining.filter((r) => fields.includes(r.key))
      return {
        name,
        reason,
        fields: fields.filter((k) => rows.some((r) => r.key === k)),
        pairs: rows.length,
      }
    })
    .filter((g) => g.pairs)
}
