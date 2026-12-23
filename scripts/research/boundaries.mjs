// A configuration field can have different prerequisites on audio and watches.
// Classify only the remaining gaps, without assuming live hardware support.
const groups = [
  [
    "Local watch files",
    "dial exerciseReport",
    "All models support local PNG and GPX files. Only D398 has an experimental photo transfer. Summary and route retrieval need compatible records in an owner session.",
  ],
  [
    "Watch measurements",
    "heartRate bloodOxygen sleep stress todayActivities",
    "Pulse notifications require an exposed Heart Rate service. The CMF history reader accepts matching record formats and skips incompatible versions. Local files use the Watch Pro 2 layout. Physical sync is unverified.",
  ],
  [
    "Watch services",
    "aiDial aiCoach aiRecording chatGPT epo",
    "The service contract, account or data provider and device transfer path are missing.",
  ],
  [
    "Weather",
    "weatherUpdate",
    "A manual Open-Meteo search provides a one-time forecast. The watch must accept the message version and confirm receipt. Check the display manually.",
  ],
  [
    "Phone integration",
    "appNotification notification callReminder frequentContacts calendarSync musicPlayback quickReply",
    "A browser cannot assume system notification, call, contacts, calendar or media privileges. An owner session can edit favourites and compatible quick replies, show a local message, control a local player and toggle call reminders.",
  ],
  [
    "Watch settings",
    "alarms commonSports dnd dndScheduled findDevice goal hour24 length reminder temperature wakeOn weight widgets worldClock workoutDetection quickGestures aiCrownShortcut videoDial",
    "Watch settings vary by protocol. The session edits existing alarms and sports order after readback. DND requires a simple flag. D398 widgets are read-only. Units, time format and goals still need manual verification.",
  ],
  [
    "Private health features",
    "healthInfo healthMonitoring healthReminder activeScore cycles trainingLoad cyclesSwitch healthInterval heartRateInterval maxOxy sleepAdvance sleepMode sleepSwitch",
    "The owner can send a profile and change reminders and monitoring settings. Only extended legacy workouts expose score and load. Additional metrics, alerts and advanced schedules need validated layouts and explicit consent.",
  ],
  [
    "Source services",
    "essentialSync recording isEssentialNote",
    "The app has separate note, recording or sync integrations. Manual local voice memos require an identifiable microphone and explicit consent. Device recordings and account sync require separate integrations.",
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
    "Standby accepts four minute values only after a matching three-byte report. Timing and other models’ volume ranges still need hardware verification.",
  ],
  [
    "Calibration",
    "transparencyModeCalibration personalizedAnc audiodo mimi",
    "Existing profiles may be selectable. The measurement and calibration procedures are missing.",
  ],
  [
    "Audio processing",
    "advancedEq diracOpteoSupport spatialAudio supportMiddleEq supportStudio supportSoundMode ultraBass noiseReduction",
    "Processing depends on mode combinations, version and response shape. Some curves and modes are read-only. Speaker boost preserves an existing strength. Night mode needs a valid three-byte response.",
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
