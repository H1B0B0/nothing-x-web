# Nothing X 3.10.7 compatibility inventory

The Android tables contain **27 product names** across **31 hardware references** and 95 unique product IDs. ID 97EF75 is listed under B198 globally and B186 in China. Both describe the yellow Headphone (a). The web catalogue also retains B195 and B197 from Ear (web). Those two revisions are outside this comparison.

Across 55 configuration records, the audit counts 91 distinct capability fields and 113 model and button combinations. Each combination uses a device, button and gesture tuple. Left and right configurations can share a template.

Of 373 model and capability pairs, 102 have a corresponding control in the PWA, 119 have partial coverage and 152 have no matching control. These are static code mappings. They do not measure feature parity or hardware test results.

A field counts once per hardware reference if any configuration enables it. A capability can depend on region, version, phone or a paired service. Missing fields are unknown. Battery, device information and latency are common examples of controls that can work without a positive flag. The watch dashboard reads standard Bluetooth data separately from the private watch functions listed here.

## Gesture audit

Of 452 distinct hardware, device, button, gesture and operation combinations, 441 are in the web allowlists. This compares numbers only. The inventory excludes platform-specific options, non-customisable operations and negative menu IDs. A match does not establish that the call context or a dependent service is implemented.

Unmatched tuples follow device.button.gesture.operation. These include call-only controls and version-dependent actions.

- **B157** 2.1.7.10, 2.1.9.10
- **B172** 4.1.2.3, 4.1.2.25, 4.1.3.26
- **B187** 4.1.2.3, 4.1.2.25, 4.1.3.26
- **B189** 4.1.2.3, 4.1.2.25, 4.1.3.26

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
| CMF Buds Pro 2 | B172 | B172 | 2B353E, A7B220, CA36A6, F29566 | 1 | 9 |
| Ear (3) | B173 | B173 | 7D46E5, C1EBFD | 1 | 5 |
| Ear (open) | B174 | B174 | CC3444, FC3AAF | 3 | 4 |
| CMF Headphone Pro | B175 | B175 | 1EFB39, 563DA5, 73C9EB | 1 | 4 |
| CMF Buds 2 | B179 | B179 | 19EF24, D9AB5D, FF2AB0 | 1 | 4 |
| Ear (1) | B181 | B181 | 31D53D, 624011 | 3 | 2 |
| Ear (a) | B183 | B162 | 404D6D, 839E9A, C34F3B | 1 | 4 |
| CMF Buds 2 Plus | B184 | B184 | 4AEB6E, 5C587F | 1 | 4 |
| CMF Buds 2a | B185 | B185 | 509CAE, 70F8E3, ED5412 | 1 | 4 |
| Headphone (a) | B186 | B186 | 97EF75, 98D02B, BFD53B, DE8953 | 1 | 3 |
| CMF Buds Pro 2 | B187 | B172 | 0F1A4F, 1253C0, 2F45F5, E1BE45 | 1 | 9 |
| CMF Clip Pro | B189 | B189 | 8F28ED, DA1280, DCD2CB, E6673A | 2 | 9 |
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

- **Mapped (4)** customEQ, dualConnection, earTipFitTest, highQualityAudio
- **Partial (5)** advancedEq, ancLevel, controls, mimi, personalizedAnc
- **Missing (0)** —

### Ear (stick) · B157

- **Mapped (1)** customEQ
- **Partial (4)** advancedEq, ancLevel, controls, noiseReduction
- **Missing (0)** —

### Ear (a) · B162

- **Mapped (5)** customEQ, dualConnection, earTipFitTest, highQualityAudio, ultraBass
- **Partial (2)** ancLevel, controls
- **Missing (0)** —

### CMF Buds Pro · B163

- **Mapped (1)** customEQ
- **Partial (2)** ancLevel, controls
- **Missing (0)** —

### CMF Neckband Pro · B164

- **Mapped (3)** customEQ, dualConnection, ultraBass
- **Partial (3)** ancLevel, controls, spatialAudio
- **Missing (0)** —

### CMF Buds · B168

- **Mapped (3)** customEQ, dualConnection, ultraBass
- **Partial (3)** ancLevel, controls, diracOpteoSupport
- **Missing (0)** —

### Headphone (1) · B170

- **Mapped (5)** customEQ, dualConnection, earDetection, highQualityAudio, ultraBass
- **Partial (7)** advancedEq, ancLevel, audiodo, controls, eq, magicButton, spatialAudio
- **Missing (2)** findDevice, supportExplore

### Ear · B171

- **Mapped (5)** customEQ, dualConnection, earTipFitTest, highQualityAudio, ultraBass
- **Partial (4)** advancedEq, ancLevel, controls, mimi
- **Missing (0)** —

### CMF Buds Pro 2 · B172

- **Mapped (5)** customEQ, dualConnection, earTipFitTest, highQualityAudio, ultraBass
- **Partial (5)** ancLevel, controls, diracOpteoSupport, smartKnob, spatialAudio
- **Missing (0)** —

### Ear (3) · B173

- **Mapped (8)** callTransparency, customEQ, dualConnection, earTipFitTest, highQualityAudio, superMic, ultraBass, walkieTalkieMode
- **Partial (6)** advancedEq, ancLevel, audiodo, controls, eq, spatialAudio
- **Missing (2)** essentialSync, supportExplore

### Ear (open) · B174

- **Mapped (2)** customEQ, dualConnection
- **Partial (3)** advancedEq, controls, eq
- **Missing (1)** adapterVolume

### CMF Headphone Pro · B175

- **Mapped (3)** customEQ, dualConnection, highQualityAudio
- **Partial (5)** ancLevel, audiodo, controls, diracOpteoSupport, spatialAudio
- **Missing (2)** findDevice, powerOffTime

### CMF Buds 2 · B179

- **Mapped (4)** customEQ, dualConnection, earTipFitTest, ultraBass
- **Partial (4)** ancLevel, controls, diracOpteoSupport, spatialAudio
- **Missing (0)** —

### Ear (1) · B181

- **Mapped (0)** —
- **Partial (3)** ancLevel, controls, eq
- **Missing (1)** findDevice

### Ear (a) · B183

- **Mapped (5)** customEQ, dualConnection, earTipFitTest, highQualityAudio, ultraBass
- **Partial (3)** ancLevel, controls, eq
- **Missing (0)** —

### CMF Buds 2 Plus · B184

- **Mapped (5)** customEQ, dualConnection, earTipFitTest, highQualityAudio, ultraBass
- **Partial (5)** ancLevel, audiodo, controls, diracOpteoSupport, spatialAudio
- **Missing (0)** —

### CMF Buds 2a · B185

- **Mapped (3)** customEQ, dualConnection, ultraBass
- **Partial (3)** ancLevel, controls, diracOpteoSupport
- **Missing (0)** —

### Headphone (a) · B186

- **Mapped (4)** customEQ, dualConnection, highQualityAudio, ultraBass
- **Partial (6)** advancedEq, ancLevel, controls, eq, magicButton, spatialAudio
- **Missing (4)** findDevice, powerOffTime, supportExplore, transparencyModeCalibration

### CMF Buds Pro 2 · B187

- **Mapped (5)** customEQ, dualConnection, earTipFitTest, highQualityAudio, ultraBass
- **Partial (5)** ancLevel, controls, diracOpteoSupport, smartKnob, spatialAudio
- **Missing (0)** —

### CMF Clip Pro · B189

- **Mapped (6)** customEQ, dualConnection, highQualityAudio, longPowerMode, supportLeakageProtection, ultraBass
- **Partial (4)** clipSmartDial, controls, diracOpteoSupport, spatialAudio
- **Missing (2)** dualConnectionDelete, supportMoreVolumeMode

### Ear (3a) · B190

- **Mapped (4)** customEQ, dualConnection, earTipFitTest, highQualityAudio
- **Partial (5)** advancedEq, ancLevel, controls, eq, spatialAudio
- **Missing (4)** essentialSync, recording, selfCheckTool, supportExplore

### Ear (note) · B191

- **Mapped (0)** —
- **Partial (0)** —
- **Missing (1)** isEssentialNote

### Headphone (1) Pro · B192

- **Mapped (4)** customEQ, dualConnection, earDetection, highQualityAudio
- **Partial (8)** advancedEq, ancLevel, audiodo, controls, eq, spatialAudio, supportMiddleEq, supportStudio
- **Missing (3)** findDevice, supportAuracast, supportExplore

### CMF Buds Neo · B193

- **Mapped (3)** customEQ, dualConnection, ultraBass
- **Partial (4)** ancLevel, controls, diracOpteoSupport, spatialAudio
- **Missing (0)** —

### Headphone (a) · B198

- **Mapped (4)** customEQ, dualConnection, highQualityAudio, ultraBass
- **Partial (6)** advancedEq, ancLevel, controls, eq, magicButton, spatialAudio
- **Missing (4)** findDevice, powerOffTime, supportExplore, transparencyModeCalibration

### Ear (3) · B201

- **Mapped (8)** callTransparency, customEQ, dualConnection, earTipFitTest, highQualityAudio, superMic, ultraBass, walkieTalkieMode
- **Partial (6)** advancedEq, ancLevel, audiodo, controls, eq, spatialAudio
- **Missing (2)** essentialSync, supportExplore

### CMF Watch Pro · D395

- **Mapped (0)** —
- **Partial (0)** —
- **Missing (27)** alarms, appNotification, bloodOxygen, callReminder, commonSports, dial, dnd, epo, exerciseReport, findDevice, frequentContacts, goal, healthInfo, healthMonitoring, healthReminder, heartRate, hour24, length, musicPlayback, notification, sleep, stress, temperature, todayActivities, wakeOn, weatherUpdate, weight

### CMF Watch Pro 2 · D398

- **Mapped (0)** —
- **Partial (0)** —
- **Missing (37)** activeScore, aiDial, alarms, appNotification, bloodOxygen, callReminder, chatGPT, commonSports, cycles, dial, dnd, epo, exerciseReport, findDevice, frequentContacts, goal, healthInfo, healthMonitoring, healthReminder, heartRate, hour24, length, musicPlayback, notification, quickReply, reminder, sleep, stress, temperature, todayActivities, trainingLoad, wakeOn, weatherUpdate, weight, widgets, workoutDetection, worldClock

### CMF Watch 3 Pro · D399

- **Mapped (0)** —
- **Partial (0)** —
- **Missing (50)** activeScore, aiCoach, aiCrownShortcut, aiRecording, alarms, appNotification, bloodOxygen, calendarSync, callReminder, chatGPT, commonSports, cycles, cyclesSwitch, dial, dnd, dndScheduled, epo, exerciseReport, findDevice, frequentContacts, goal, healthInfo, healthInterval, healthMonitoring, healthReminder, heartRate, heartRateInterval, hour24, length, maxOxy, musicPlayback, notification, quickGestures, quickReply, reminder, sleep, sleepAdvance, sleepMode, sleepSwitch, stress, temperature, todayActivities, trainingLoad, videoDial, wakeOn, weatherUpdate, weight, widgets, workoutDetection, worldClock

### CMF Speaker S · E494

- **Mapped (1)** dualConnection
- **Partial (4)** controls, eq, spatialAudio, supportSoundMode
- **Missing (5)** customEQ, dualConnectionDelete, supportPartyMode, supportStereMode, ultraBass

### CMF Speaker M · E495

- **Mapped (1)** dualConnection
- **Partial (4)** controls, eq, spatialAudio, supportSoundMode
- **Missing (5)** customEQ, dualConnectionDelete, supportPartyMode, supportStereMode, ultraBass
