// A configuration field can have different prerequisites on audio and watches.
// Classify only the remaining gaps, without assuming live hardware support.
const groups = [
  [
    "Local watch files",
    "dial exerciseReport",
    "All three watches have local PNG, GPX, TCX and decoded record tools. Only D398 has an experimental photo transfer. Summary and route retrieval need compatible records in an owner session.",
  ],
  [
    "Watch measurements",
    "heartRate bloodOxygen sleep stress todayActivities",
    "A standard pulse stream or snapshot depends on the available GATT properties. CMF history can show a dated reading. Watch Pro 2 workout messages need a linked session. Sleep timelines depend on validated stage intervals. Offline TCX import needs timed samples. Physical sync is unverified.",
  ],
  [
    "Watch services",
    "aiDial aiCoach aiRecording chatGPT epo",
    "The Watch 3 Pro can show a course count. Coaching, account services, voice features and satellite assistance require additional service and device integration.",
  ],
  [
    "Weather",
    "weatherUpdate",
    "A manual Open-Meteo search provides a one-time forecast. The watch can request a forecast without acknowledging delivery. Check the display manually.",
  ],
  [
    "Phone integration",
    "appNotification notification callReminder frequentContacts calendarSync musicPlayback quickReply",
    "The PWA sends its own battery alerts and messages in an active session. It cannot read other apps’ notifications. A local calendar import adds selected reminders only. The dedicated calendar and system media services remain unavailable.",
  ],
  [
    "Watch settings",
    "alarms commonSports dnd dndScheduled findDevice goal hour24 length reminder temperature wakeOn weight widgets worldClock workoutDetection quickGestures aiCrownShortcut videoDial",
    "Watch settings vary by protocol. The session edits existing alarms and sports order after readback. D399 has a separate DND schedule, gesture switch and conditional crown assignments. D398 edits compatible widget layouts. Tasks and world clocks require a matching record. All three models can request an opt-in foreground chime in an owner session. D399 has experimental screen and V2 reminder reads. Device settings require physical verification.",
  ],
  [
    "Private health features",
    "healthInfo healthMonitoring healthReminder activeScore cycles trainingLoad cyclesSwitch healthInterval heartRateInterval maxOxy sleepAdvance sleepMode sleepSwitch",
    "The owner can send a profile and change reminders and monitoring settings. Compatible records can show vitality, sleep and training load. Cycle changes preserve recorded dates. Additional metrics and health alerts need hardware verification.",
  ],
  [
    "Source services",
    "essentialSync recording isEssentialNote",
    "Ear (note) setup links to the official Essential listings. Local Ear (3) and Ear (3a) voice memos require a matching microphone and consent. The PWA cannot sync recordings with an Essential account.",
  ],
  [
    "Audio routing",
    "supportAuracast supportPartyMode supportStereMode",
    "Group mode and Auracast connection status are read-only. Discovery, creating groups and joining broadcasts remain unavailable.",
  ],
  [
    "Pairing management",
    "dualConnectionDelete",
    "The current host list supports secondary connection changes. Forgetting a device is a separate persistent operation with no verified web flow.",
  ],
  [
    "Audio protocol",
    "powerOffTime adapterVolume supportMoreVolumeMode",
    "Standby accepts five duration values only after a matching three-byte report. Timing and other models’ volume ranges still need hardware verification.",
  ],
  [
    "Calibration",
    "transparencyModeCalibration personalizedAnc audiodo mimi",
    "Existing profiles may be selectable. Ear (2) and Ear expose Mimi intensity on compatible versions. The measurement and calibration procedures are missing.",
  ],
  [
    "Audio processing",
    "advancedEq diracOpteoSupport spatialAudio supportMiddleEq supportStudio supportSoundMode ultraBass noiseReduction",
    "Processing depends on mode combinations, version and response shape. Some curves and modes are read-only. Dirac packet width selection needs hardware checks.",
  ],
  [
    "Gesture integrations",
    "controls magicButton smartKnob clipSmartDial",
    "The web client maps configurable gesture slots, restores compatible defaults and can copy matching controls between sides. Platform actions, service integrations and fixed actions can depend on the phone.",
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
