# Nothing X 3.10.7 compatibility inventory

The Android tables contain **27 product names** across **31 hardware references** and 95 unique product IDs. ID 97EF75 is listed under B198 globally and B186 in China. Both describe the yellow Headphone (a). The web catalogue also retains B195 and B197 from Ear (web). Those two revisions are outside this comparison.

Across 55 configuration records, the audit counts 91 distinct capability fields and 119 model and button combinations. Each combination uses a device, button and gesture tuple. Left and right configurations can share a template.

Of 373 model and capability pairs, 156 have a corresponding control in the PWA, 195 have partial coverage and 22 have no matching control. These are static code mappings. They do not measure feature parity or hardware test results.

A field counts once per hardware reference if any configuration enables it. A capability can depend on region, version, phone or a paired service. Missing fields are unknown. Battery, device information and latency are common examples of controls that can work without a positive flag. The watch dashboard reads standard Bluetooth data separately from the private watch functions listed here.

Watch controls are experimental. The optional CMF session requires a successful handshake and a valid battery reply. Watch Pro 2 offers [first pairing](watch-pairing.md). Other models need an existing owner key. All watch controls count as partial, including the GPX reader and local photo editor. Music controls apply only to the local player. The PWA can send its own battery alerts. User-selected calendar events become one-time reminders on D398 and D399. The separate watch calendar is still unavailable. Weight covers local input conversion only. Coaching covers the number of entries in a compatible course packet. D399 uses a separate schedule for Do Not Disturb. See the [watch settings](planner-v7.md), [crown and alerts](watch-v8.md) and [health controls](history-v8.md) for wire formats and limits.

## Remaining work by area

This table includes every partial or missing pair once. Each device section below lists the exact fields in each category.

| Area | Pairs | Remaining dependency | Fields |
| --- | ---: | --- | --- |
| Local watch files | 6 | All three watches have local PNG, GPX, TCX and decoded record tools. Only D398 has an experimental photo transfer. Summary and route retrieval need compatible records in an owner session. | dial, exerciseReport |
| Watch measurements | 15 | A standard pulse stream or snapshot depends on the available GATT properties. CMF history can show a dated reading. Watch Pro 2 workout messages need a linked session. Sleep timelines depend on validated stage intervals. Offline TCX import needs timed samples. Physical sync is unverified. | heartRate, bloodOxygen, sleep, stress, todayActivities |
| Watch services | 8 | The Watch 3 Pro can show a course count. Coaching, account services, voice features and satellite assistance require additional service and device integration. | aiDial, aiCoach, aiRecording, chatGPT, epo |
| Weather | 3 | A manual Open-Meteo search provides a one-time forecast. The watch can request a forecast without acknowledging delivery. Check the display manually. | weatherUpdate |
| Phone integration | 18 | The PWA sends its own battery alerts and messages in an active session. It cannot read other apps’ notifications. A local calendar import adds selected reminders only. The dedicated calendar and system media services remain unavailable. | appNotification, notification, callReminder, frequentContacts, calendarSync, musicPlayback, quickReply |
| Watch settings | 42 | Watch settings vary by protocol. The session edits existing alarms and sports order after readback. D399 has a separate DND schedule, gesture switch and conditional crown assignments. D398 edits compatible widget layouts. Tasks and world clocks require a matching record. All three models can request an opt-in foreground chime in an owner session. D399 has experimental screen and V2 reminder reads. Device settings require physical verification. | alarms, commonSports, dnd, dndScheduled, findDevice, goal, hour24, length, reminder, temperature, wakeOn, weight, widgets, worldClock, workoutDetection, quickGestures, aiCrownShortcut, videoDial |
| Private health features | 22 | The owner can send a profile and change reminders and monitoring settings. Compatible records can show vitality, sleep and training load. Cycle changes preserve recorded dates. Additional metrics and health alerts need hardware verification. | healthInfo, healthMonitoring, healthReminder, activeScore, cycles, trainingLoad, cyclesSwitch, healthInterval, heartRateInterval, maxOxy, sleepAdvance, sleepMode, sleepSwitch |
| Source services | 5 | Ear (note) setup links to the official Essential listings. Local Ear (3) and Ear (3a) voice memos require a matching microphone and consent. The PWA cannot sync recordings with an Essential account. | essentialSync, recording, isEssentialNote |
| Audio routing | 5 | Group mode and Auracast connection status are read-only. Discovery, creating groups and joining broadcasts remain unavailable. | supportAuracast, supportPartyMode, supportStereMode |
| Pairing management | 3 | The current host list supports secondary connection changes. Forgetting a device is a separate persistent operation with no verified web flow. | dualConnectionDelete |
| Calibration | 11 | Existing profiles may be selectable. Ear (2) and Ear expose Mimi intensity on compatible versions. The measurement and calibration procedures are missing. | transparencyModeCalibration, personalizedAnc, audiodo, mimi |
| Audio processing | 38 | Processing depends on mode combinations, version and response shape. Some curves and modes are read-only. Dirac packet width selection needs hardware checks. | advancedEq, diracOpteoSupport, spatialAudio, supportMiddleEq, supportStudio, noiseReduction |
| Gesture integrations | 33 | The web client maps configurable gesture slots, restores compatible defaults and can copy matching controls between sides. Platform actions, service integrations and fixed actions can depend on the phone. | controls, magicButton, smartKnob, clipSmartDial |
| Local diagnostics | 1 | The PWA checks live read responses. It does not enter the factory test session, collect hardware logs or upload a service report. | selfCheckTool |
| Local EQ gallery | 7 | The PWA includes original local curves and comparison. It has no connection to the official online catalogue. | supportExplore |

## Gesture audit

Of 458 distinct hardware, device, button, gesture and operation combinations, 458 are in the web allowlists. This compares numbers only. The inventory excludes platform-specific options, non-customisable operations and negative menu IDs. A match does not establish that the call context or a dependent service is implemented.

Case controls on B172, B187 and B189 have separate button identifiers for media (1) and calls (9). The Android field callControlsButton disambiguates them. Ear (stick) noise gestures are gated by version.


## Product IDs

| Device | Hardware | Web profile | IDs in global and China tables | Rules | Gesture slots |
| --- | --- | --- | --- | ---: | ---: |
| Ear (2) | B155 | B155 | ACC520, DEE8C0 | 2 | 4 |
| Ear (stick) | B157 | B157 | 1016DD | 3 | 4 |
| Ear (a) | B162 | B162 | 03464E, 5E3FBC, 8B6380 | 1 | 4 |
| CMF Buds Pro | B163 | B163 | 2EB1CA, 5F8F82, ADD2C4 | 1 | 4 |
| CMF Neckband Pro | B164 | B164 | 26C190, 4DFC4A, AE35FD | 1 | 3 |
| CMF Buds | B168 | B168 | 150A27, ACCE54, D35E18 | 1 | 4 |
| Headphone (1) | B170 | B170 | 2D6FDA, C19ECD | 2 | 3 |
| Ear | B171 | B171 | A20444, FEB1C7 | 1 | 4 |
| CMF Buds Pro 2 | B172 | B172 | 2B353E, A7B220, CA36A6, F29566 | 1 | 11 |
| Ear (3) | B173 | B173 | 7D46E5, C1EBFD | 1 | 5 |
| Ear (open) | B174 | B174 | CC3444, FC3AAF | 3 | 4 |
| CMF Headphone Pro | B175 | B175 | 1EFB39, 563DA5, 73C9EB | 1 | 4 |
| CMF Buds 2 | B179 | B179 | 19EF24, D9AB5D, FF2AB0 | 1 | 4 |
| Ear (1) | B181 | B181 | 31D53D, 624011 | 3 | 2 |
| Ear (a) | B183 | B162 | 404D6D, 839E9A, C34F3B | 1 | 4 |
| CMF Buds 2 Plus | B184 | B184 | 4AEB6E, 5C587F | 1 | 4 |
| CMF Buds 2a | B185 | B185 | 509CAE, 70F8E3, ED5412 | 1 | 4 |
| Headphone (a) | B186 | B186 | 97EF75, 98D02B, BFD53B, DE8953 | 1 | 3 |
| CMF Buds Pro 2 | B187 | B172 | 0F1A4F, 1253C0, 2F45F5, E1BE45 | 1 | 11 |
| CMF Clip Pro | B189 | B189 | 8F28ED, DA1280, DCD2CB, E6673A | 2 | 11 |
| Ear (3a) | B190 | B190 | 148887, 7B2328, DB45D3, E9C3BE | 4 | 5 |
| Ear (note) | B191 | B191 | 3824DB, F5C1ED | 1 | 0 |
| Headphone (1) Pro | B192 | B192 | 086485, CDFDEC | 1 | 3 |
| CMF Buds Neo | B193 | B193 | 7EFA9B, 8919B6, B9A055 | 1 | 4 |
| Headphone (a) | B198 | B186 | 6F6C71, 79B3A9, 810478, 97EF75, A292C6 | 1 | 3 |
| Ear (3) | B201 | B173 | No SKU in this snapshot | 1 | 5 |
| CMF Watch Pro | D395 | D395 | 82D5BB7201, 82D5BB7202, 82D5BB7203, 82D5BB7204, 82D5BB7205, 82D5BB7206, 82D5BB7207, 82D5BB7208 (watch code 82D5BB72) | 1 | 0 |
| CMF Watch Pro 2 | D398 | D398 | 34F7285101, 34F7285109, 34F7285110, 34F7285111, 34F7285112, 34F7285113, 34F7285114, 34F7285115, 34F7285116 (watch code 34F72851) | 1 | 0 |
| CMF Watch 3 Pro | D399 | D399 | No SKU in this snapshot (watch code 335BBD62) | 11 | 0 |
| CMF Speaker S | E494 | E494 | 005E66, 0C3B55, 373872, 3B23CD | 2 | 1 |
| CMF Speaker M | E495 | E495 | 5C7AEB, 7D7D95, A2D628, AA095A | 2 | 1 |

## Feature coverage

Partial includes existing hearing profiles without a calibration wizard, presets without an editor, a subset of modes or gestures, and read-only state. The original field names make the comparison reproducible.

### Ear (2) · B155

- **Mapped (5)** ancLevel, customEQ, dualConnection, earTipFitTest, highQualityAudio
- **Partial (4)** advancedEq, controls, mimi, personalizedAnc
- **Missing (0)** —

### Ear (stick) · B157

- **Mapped (2)** ancLevel, customEQ
- **Partial (3)** advancedEq, controls, noiseReduction
- **Missing (0)** —

### Ear (a) · B162

- **Mapped (6)** ancLevel, customEQ, dualConnection, earTipFitTest, highQualityAudio, ultraBass
- **Partial (1)** controls
- **Missing (0)** —

### CMF Buds Pro · B163

- **Mapped (2)** ancLevel, customEQ
- **Partial (1)** controls
- **Missing (0)** —

### CMF Neckband Pro · B164

- **Mapped (4)** ancLevel, customEQ, dualConnection, ultraBass
- **Partial (2)** controls, spatialAudio
- **Missing (0)** —

### CMF Buds · B168

- **Mapped (4)** ancLevel, customEQ, dualConnection, ultraBass
- **Partial (2)** controls, diracOpteoSupport
- **Missing (0)** —

### Headphone (1) · B170

- **Mapped (8)** ancLevel, customEQ, dualConnection, earDetection, eq, findDevice, highQualityAudio, ultraBass
- **Partial (6)** advancedEq, audiodo, controls, magicButton, spatialAudio, supportExplore
- **Missing (0)** —

### Ear · B171

- **Mapped (6)** ancLevel, customEQ, dualConnection, earTipFitTest, highQualityAudio, ultraBass
- **Partial (3)** advancedEq, controls, mimi
- **Missing (0)** —

### CMF Buds Pro 2 · B172

- **Mapped (6)** ancLevel, customEQ, dualConnection, earTipFitTest, highQualityAudio, ultraBass
- **Partial (4)** controls, diracOpteoSupport, smartKnob, spatialAudio
- **Missing (0)** —

### Ear (3) · B173

- **Mapped (10)** ancLevel, callTransparency, customEQ, dualConnection, earTipFitTest, eq, highQualityAudio, superMic, ultraBass, walkieTalkieMode
- **Partial (5)** advancedEq, audiodo, controls, spatialAudio, supportExplore
- **Missing (1)** essentialSync

### Ear (open) · B174

- **Mapped (4)** adapterVolume, customEQ, dualConnection, eq
- **Partial (2)** advancedEq, controls
- **Missing (0)** —

### CMF Headphone Pro · B175

- **Mapped (6)** ancLevel, customEQ, dualConnection, findDevice, highQualityAudio, powerOffTime
- **Partial (4)** audiodo, controls, diracOpteoSupport, spatialAudio
- **Missing (0)** —

### CMF Buds 2 · B179

- **Mapped (5)** ancLevel, customEQ, dualConnection, earTipFitTest, ultraBass
- **Partial (3)** controls, diracOpteoSupport, spatialAudio
- **Missing (0)** —

### Ear (1) · B181

- **Mapped (3)** ancLevel, eq, findDevice
- **Partial (1)** controls
- **Missing (0)** —

### Ear (a) · B183

- **Mapped (7)** ancLevel, customEQ, dualConnection, earTipFitTest, eq, highQualityAudio, ultraBass
- **Partial (1)** controls
- **Missing (0)** —

### CMF Buds 2 Plus · B184

- **Mapped (6)** ancLevel, customEQ, dualConnection, earTipFitTest, highQualityAudio, ultraBass
- **Partial (4)** audiodo, controls, diracOpteoSupport, spatialAudio
- **Missing (0)** —

### CMF Buds 2a · B185

- **Mapped (4)** ancLevel, customEQ, dualConnection, ultraBass
- **Partial (2)** controls, diracOpteoSupport
- **Missing (0)** —

### Headphone (a) · B186

- **Mapped (8)** ancLevel, customEQ, dualConnection, eq, findDevice, highQualityAudio, powerOffTime, ultraBass
- **Partial (5)** advancedEq, controls, magicButton, spatialAudio, supportExplore
- **Missing (1)** transparencyModeCalibration

### CMF Buds Pro 2 · B187

- **Mapped (6)** ancLevel, customEQ, dualConnection, earTipFitTest, highQualityAudio, ultraBass
- **Partial (4)** controls, diracOpteoSupport, smartKnob, spatialAudio
- **Missing (0)** —

### CMF Clip Pro · B189

- **Mapped (7)** customEQ, dualConnection, highQualityAudio, longPowerMode, supportLeakageProtection, supportMoreVolumeMode, ultraBass
- **Partial (4)** clipSmartDial, controls, diracOpteoSupport, spatialAudio
- **Missing (1)** dualConnectionDelete

### Ear (3a) · B190

- **Mapped (6)** ancLevel, customEQ, dualConnection, earTipFitTest, eq, highQualityAudio
- **Partial (6)** advancedEq, controls, recording, selfCheckTool, spatialAudio, supportExplore
- **Missing (1)** essentialSync

### Ear (note) · B191

- **Mapped (0)** —
- **Partial (1)** isEssentialNote
- **Missing (0)** —

### Headphone (1) Pro · B192

- **Mapped (7)** ancLevel, customEQ, dualConnection, earDetection, eq, findDevice, highQualityAudio
- **Partial (8)** advancedEq, audiodo, controls, spatialAudio, supportAuracast, supportExplore, supportMiddleEq, supportStudio
- **Missing (0)** —

### CMF Buds Neo · B193

- **Mapped (4)** ancLevel, customEQ, dualConnection, ultraBass
- **Partial (3)** controls, diracOpteoSupport, spatialAudio
- **Missing (0)** —

### Headphone (a) · B198

- **Mapped (8)** ancLevel, customEQ, dualConnection, eq, findDevice, highQualityAudio, powerOffTime, ultraBass
- **Partial (5)** advancedEq, controls, magicButton, spatialAudio, supportExplore
- **Missing (1)** transparencyModeCalibration

### Ear (3) · B201

- **Mapped (10)** ancLevel, callTransparency, customEQ, dualConnection, earTipFitTest, eq, highQualityAudio, superMic, ultraBass, walkieTalkieMode
- **Partial (5)** advancedEq, audiodo, controls, spatialAudio, supportExplore
- **Missing (1)** essentialSync

### CMF Watch Pro · D395

- **Mapped (0)** —
- **Partial (26)** alarms, appNotification, bloodOxygen, callReminder, commonSports, dial, dnd, exerciseReport, findDevice, frequentContacts, goal, healthInfo, healthMonitoring, healthReminder, heartRate, hour24, length, musicPlayback, notification, sleep, stress, temperature, todayActivities, wakeOn, weatherUpdate, weight
- **Missing (1)** epo

### CMF Watch Pro 2 · D398

- **Mapped (0)** —
- **Partial (33)** activeScore, alarms, appNotification, bloodOxygen, callReminder, commonSports, cycles, dial, dnd, exerciseReport, findDevice, frequentContacts, goal, healthInfo, healthMonitoring, healthReminder, heartRate, hour24, length, musicPlayback, notification, quickReply, reminder, sleep, stress, temperature, todayActivities, trainingLoad, wakeOn, weatherUpdate, weight, widgets, worldClock
- **Missing (4)** aiDial, chatGPT, epo, workoutDetection

### CMF Watch 3 Pro · D399

- **Mapped (0)** —
- **Partial (41)** activeScore, aiCoach, aiCrownShortcut, alarms, appNotification, bloodOxygen, callReminder, commonSports, cycles, cyclesSwitch, dial, dnd, dndScheduled, exerciseReport, findDevice, frequentContacts, goal, healthInfo, healthInterval, healthMonitoring, healthReminder, heartRate, heartRateInterval, hour24, length, musicPlayback, notification, quickGestures, quickReply, reminder, sleep, sleepAdvance, stress, temperature, todayActivities, trainingLoad, wakeOn, weatherUpdate, weight, widgets, worldClock
- **Missing (9)** aiRecording, calendarSync, chatGPT, epo, maxOxy, sleepMode, sleepSwitch, videoDial, workoutDetection

### CMF Speaker S · E494

- **Mapped (6)** customEQ, dualConnection, eq, spatialAudio, supportSoundMode, ultraBass
- **Partial (3)** controls, supportPartyMode, supportStereMode
- **Missing (1)** dualConnectionDelete

### CMF Speaker M · E495

- **Mapped (6)** customEQ, dualConnection, eq, spatialAudio, supportSoundMode, ultraBass
- **Partial (3)** controls, supportPartyMode, supportStereMode
- **Missing (1)** dualConnectionDelete
