# Android command index

The analysis found 124 distinct audio command and event numbers under 126 symbolic names. Of those numbers, 67 occur as hexadecimal literals in the 7 web Bluetooth files checked. This is a source cross-reference. A literal can be a read, a notification handler, a write or an unused constant. It cannot establish compatibility by itself.

Of 22 additional values in the web client, 18 also occur at candidate command sites in the ARMv7 Flutter build. These require independent semantic checks. The DEX constants alone do not describe them.

## ARMv7 cross-check

The pinned library contains 97 distinct immediate values in the selected audio ranges followed by a direct call to one of two shared routines within 13 instructions. This is a structural match. It does not prove that the argument reaches the call unchanged, that the command is enabled, or that its payload is valid on every product.

| Additional web value | ARM instruction offsets | Web files |
| --- | --- | --- |
| 0xC045 | 0x200a474, 0x200a58c | settings.ts |
| 0xC05A | 0x20121f8 | session.ts, audioOptions.ts |
| 0xC05E | 0x200eed0 | settings.ts |
| 0xC05F | 0x2011024 | audioOptions.ts |
| 0xC060 | 0x200ec54 | settings.ts |
| 0xC061 | 0x3ab3eac | session.ts, audioOptions.ts |
| 0xC064 | 0x3a97658 | audioOptions.ts |
| 0xC067 | 0x20162cc, 0x3917050 | audioOptions.ts |
| 0xC06B | 0x2f2a8f4 | settings.ts, session.ts |
| 0xC078 | 0x2016fac, 0x2ec4ff0 | session.ts, audioOptions.ts |
| 0xE019 | — | session.ts |
| 0xE025 | — | session.ts |
| 0xE026 | — | settings.ts |
| 0xE029 | — | settings.ts |
| 0xF05C | 0x2012f2c | audioOptions.ts |
| 0xF05F | 0x2ec0a1c | settings.ts |
| 0xF060 | 0x36aa0c0 | audioOptions.ts |
| 0xF061 | 0x2ec0104 | settings.ts |
| 0xF063 | 0x36ac40c | audioOptions.ts |
| 0xF065 | 0x357ae7c | audioOptions.ts |
| 0xF068 | 0x36ab5b4 | audioOptions.ts |
| 0xF07E | 0x2ec48c8 | audioOptions.ts |

## Watch frame construction

The analysis matched 42 distinct command pairs to constant F5 constructors. Each site sets the header, family, fragment count, index and command in the same object. The first field is the command family. The second distinguishes operations. Offsets refer to the uncompressed ARMv7 libapp.so in this build.

Labels combine [Android builder observations](planner-v7.md), [sensor formats](history-v7.md), [Gadgetbridge](https://gadgetbridge.org/gadgets/wearables/nothing/) and the [Watch Pro 2 protocol notes](https://github.com/joshuapassos/CMF-Watch-Pro-2-BLE-Protocol). The code is shared across devices. A match does not establish support on a particular model, the body format or authority to use a private service. No watch writes are made by this analysis.

| Pair | Likely operation | ARM instruction offsets |
| --- | --- | --- |
| 005C 0002 | Battery status query | 0x3f14370 |
| 005D 0001 | Find watch | 0x35f849c |
| 005E 0001 | Activity goals | 0x1f62ae4 |
| 005F 0001 | Time format | 0x1f6249c |
| 0060 0001 | Stand reminder · set | 0x35f04dc |
| 0060 0002 | Stand reminder · query | 0x35e8f0c |
| 0061 0001 | Water reminder · set | 0x35f391c |
| 0061 0002 | Water reminder · query | 0x35e9548 |
| 0062 0001 | Raise to wake · set | 0x373c868 |
| 0062 0002 | Raise to wake · query | 0x308b524 |
| 0063 0001 | Alarm · set | 0x3c2a724 |
| 0063 0002 | Alarm · query | 0x3c2cb30 |
| 0065 0001 | App notification | 0x3f8d3b4 |
| 0095 0001 | Activity profile | 0x1f60d3c |
| 0099 0001 | Do not disturb · set | 0x1f5f98c, 0x373b2c8, 0x3f94cd4 |
| 0099 0002 | Do not disturb · query | 0x2f90e8c |
| 009B 0001 | Heart rate monitoring · set | 0x35e7050, 0x3edd460 |
| 009B 0002 | Heart rate monitoring · query | 0x35e9ea4, 0x3ac4b50 |
| 00DC 0001 | Sports · set | 0x3741258 |
| 00DC 0002 | Sports · query | 0x1f71164, 0x3744eb4, 0x3ac3f60 |
| FFFF 9055 | Watch face selection and ordering | 0x1f3d3d0, 0x35befe4 |
| FFFF 905C | Media information | 0x3f97d8c |
| FFFF 9066 | Call reminder | 0x1f79544 |
| FFFF 9067 | Length unit | 0x1f61f88 |
| FFFF 9068 | Temperature unit | 0x1f619fc |
| FFFF 906B | Weather | 0x1f641c0 |
| FFFF 906D | Home screen widgets | 0x361c34c, 0x361c6c4, 0x3aac91c |
| FFFF 906E | Quick reply result | 0x3f68720 |
| FFFF 9071 | Cycle preferences | 0x1fc0b4c |
| FFFF 9072 | Task reminders | 0x1f70c80, 0x37331d8 |
| FFFF 9073 | Quick replies | 0x1f5d80c |
| FFFF 9074 | Sleep target | 0x3a10934, 0x3a17640 |
| FFFF 9079 | Activity score | 0x1fbf4cc |
| FFFF 9083 | World clock daylight saving time | 0x361b2e4 |
| FFFF 908C | Health monitoring interval | 0x35e8928, 0x35ecb44 |
| FFFF 9092 | Crown and gesture assignments | 0x2fd88d0, 0x2fd9434, 0x2fe7c30, 0x2fe8338, 0x3aab830, 0x3ac4210 |
| FFFF 9093 | Calendar events | 0x1f26908, 0x1f2ac50 |
| FFFF 9096 | Advanced sleep monitoring | 0x35e5c48, 0x35e9b64 |
| FFFF 90A2 | Scheduled Do Not Disturb | 0x308b890, 0x399e408 |
| FFFF 90C5 | Quick gesture switch | 0x308b254, 0x373ccf8 |
| FFFF 90E0 | Stand reminder v2 | 0x35e9218, 0x35f07dc |
| FFFF 90E1 | Water reminder v2 | 0x35e9854, 0x35f3c1c |

## Audio

| Number | Android names | Builder methods | Web files | ARM sites |
| --- | --- | --- | --- | --- |
| 0xC001 | GET_PROTOCOL_VERSION | — | — | — |
| 0xC002 | GET_FIND_EAR_STATE | — | session.ts | 1 |
| 0xC003 | GET_REMOTE_MTU | — | — | — |
| 0xC004 | GET_REMOTE_VID | — | — | — |
| 0xC005 | GET_REMOTE_DEVICE_IDENTIFICATION | — | — | — |
| 0xC006 | GET_REMOTE_CONFIGURATION | remoteConfiguration | — | 1 |
| 0xC007 | GET_REMOTE_BATTERY_LEVEL | battery | settings.ts, session.ts | 1 |
| 0xC009 | GET_SUPPORTED_GESTURE | — | — | — |
| 0xC00A | GET_EARPHONE_STATUS | earphoneStatus | — | 7 |
| 0xC00B | GET_REMOTE_EXTRA_VERSION_CODE | — | — | — |
| 0xC00C | GET_REMOTE_COLOR_ID | remoteColor | settings.ts | — |
| 0xC00D | GET_SUPPORTED_FEATURE | supportFeature | settings.ts | 1 |
| 0xC00E | GET_EXTRA_FEATURE_STATUS | extraFeatureStatus | settings.ts | 1 |
| 0xC00F | GET_EQ_ID | — | — | — |
| 0xC010 | GET_HIGH_VOLUME_GAIN_LEVEL | — | — | — |
| 0xC011 | GET_AUTO_POWER_OFF_TIME | — | settings.ts | 1 |
| 0xC013 | GET_EARPHONE_CONNECTED_STATUS | — | — | — |
| 0xC014 | GET_VOLUME | — | — | — |
| 0xC015 | GET_CODEC_CAPABILITY | — | — | — |
| 0xC016 | GET_MANUFACTURE | — | — | — |
| 0xC017 | GET_BOX_LED_COLOR | — | settings.ts, session.ts | — |
| 0xC018 | GET_KEY_CONFIGURATION | keyConfiguration | settings.ts, session.ts | 1 |
| 0xC019 | GET_DEVICE_WORKING_STATUS | — | — | — |
| 0xC01C | GET_DEVICE_MODEL | deviceModel | settings.ts | — |
| 0xC01D | GET_NOISE_REDUCTION_CONFIGURATION | — | — | — |
| 0xC01E | GET_CURRENT_NOISE_REDUCTION | noiseReduction | settings.ts, session.ts | 1 |
| 0xC01F | GET_EQ_MODE | eQMode, eqMode | settings.ts, session.ts, presets.ts | 4 |
| 0xC020 | GET_PERSONALIZED_ANC | personalizedAnc | session.ts, audioOptions.ts | 1 |
| 0xC021 | GET_PERSONALIZED_NOISE_VALUE | — | — | 1 |
| 0xC022 | GET_MIMI_ENABLE | mimiSwitch | audioOptions.ts | — |
| 0xC023 | GET_MIMI_INTENSITY | mimiIntensity | settings.ts | — |
| 0xC024 | GET_MIMI_PRESET_ID | mimiPreset | — | — |
| 0xC025 | GET_MIMI_FITTING_TECH_LEVEL | mimiFetchLevel | — | — |
| 0xC026 | GET_3D_MODE | thirdSound | — | — |
| 0xC027 | GET_DUAL_ENABLE | dual | settings.ts, session.ts | 2 |
| 0xC028 | GET_DUAL_DEVICE_LIST | — | session.ts, multipoint.ts | 3 |
| 0xC029 | GET_LHDC_COMMANDS | LHDC, lhdc | audioOptions.ts | 2 |
| 0xC03D | GET_SUPPORTED_NOTIFICATION | — | — | — |
| 0xC03E | GET_REGISTERED_NOTIFICATION | — | — | — |
| 0xC03F | GET_HOST_UTC_TIME | utcTime | — | — |
| 0xC041 | GET_HOST_LAG_MODE | lagMode | settings.ts, session.ts | 1 |
| 0xC042 | GET_HOST_VERSION_DEVICE | — | settings.ts, session.ts | 2 |
| 0xC043 | GET_ADAPTIVE_EQ_MODE | — | — | — |
| 0xC044 | GET_CUSTOM_EQ_VALUE, GET_SIMPLE_CUSTOM_EQ | customEQValue, simpleCustomEQ | settings.ts, session.ts | 1 |
| 0xC04C | GET_ADVANCE_CUSTOM_EQ_MODE | advanceCustomEQMode | session.ts, audioOptions.ts | 3 |
| 0xC04D | GET_ADVANCE_CUSTOM_EQ_VALUE | advanceCustomEQValue | settings.ts, session.ts | 1 |
| 0xC04E | GET_BASS_BOOST | bassBoost, bassBoostSwitch, lowSoundSwitch | settings.ts | 1 |
| 0xC04F | GET_SPATIAL_AUDIO | spatialAudio, spatialAudioSwitch | settings.ts, session.ts, audioOptions.ts | 1 |
| 0xC050 | GET_DIRAC_OPTEO_EQ | diracOpteoEQ | settings.ts, presets.ts | 1 |
| 0xC051 | GET_ANC_FIR_MODE | — | — | — |
| 0xC053 | GET_BASS_ENHANCER_MODE | — | — | — |
| 0xC054 | GET_SMART_FREE_MODE | smartFree | — | — |
| 0xC055 | GET_SMART_ANC_MODE | smartAnc | — | — |
| 0xC056 | GET_LE_SWITCH | — | — | — |
| 0xC057 | GET_SYSTEM_AUDIO | — | — | — |
| 0xC058 | GET_HEADTRACK_START | — | — | 1 |
| 0xC059 | GET_LE_AUDIO_CONNECT_MODE | — | — | — |
| 0xC05C | GET_BOX_VERSION | — | settings.ts, session.ts | 1 |
| 0xC062 | GET_MUTUALLY_EXCLUSIVE | mutuallyExclusive | — | 1 |
| 0xC063 | GET_SKY_WALK_SUPPORT | — | — | — |
| 0xC068 | GET_STUDIO_MODE | studioMode | settings.ts, session.ts, audioOptions.ts | 1 |
| 0xC069 | GET_DETAIL_ENHANCEMENT | detailEnhancement | session.ts, audioOptions.ts | 1 |
| 0xC06C | GET_THIRD_DRIVER_ADVANCE_CUSTOM_EQ_MODE | thirdDriverAdvanceCustomEQMode | session.ts, audioOptions.ts | 1 |
| 0xC06D | GET_THIRD_DRIVER_ADVANCE_CUSTOM_EQ_VALUE | thirdDriverAdvanceCustomEQValue | settings.ts, session.ts | 1 |
| 0xC071 | GET_SCENARIO_MODE | scenarioMode | audioOptions.ts | 1 |
| 0xC072 | GET_XX_MODE_C | soundMode | settings.ts, session.ts, audioOptions.ts | 1 |
| 0xE001 | EVENT_BATTERY_CHANGED | — | settings.ts | — |
| 0xE002 | EVENT_DEVICE_STATUS_CHANGED | — | — | — |
| 0xE003 | EVENT_NOISE_REDUCTION_LEVEL_CHANGED | — | settings.ts | — |
| 0xE005 | EVENT_GAME_MODE_CHANGED | — | session.ts | — |
| 0xE006 | EVENT_DUAL_DEVICE_SWITCH_STATE | — | session.ts | — |
| 0xE009 | EVENT_WORKING_STATUS_CHANGE | — | — | — |
| 0xE00B | EVENT_LED_COLOR_SYNC_NOTIFICATION | — | session.ts | — |
| 0xE00C | EVENT_PERSONALIZE_SYNC_NOTIFICATION | — | session.ts | — |
| 0xE00D | EVENT_TIP_FIT_RESULT | — | settings.ts | — |
| 0xE00E | EVENT_DUAL_DEVICE_CONNECT_STATE | — | session.ts | — |
| 0xE014 | EVENT_MAGIC_BUTTON | — | settings.ts | — |
| 0xE015 | EVENT_HEAD_TRACK | — | — | — |
| 0xE016 | EVENT_LE_AUDIO_CONNECT | — | — | — |
| 0xE018 | EVENT_RECORDING | — | settings.ts | — |
| 0xE01C | EVENT_STUDIO_MODE | — | settings.ts, session.ts | — |
| 0xF002 | SET_WHERE_AM_I | whereAmI | finder.ts | 1 |
| 0xF003 | SET_KEY_CONFIGURATION | keyConfiguration | settings.ts | 2 |
| 0xF004 | SET_EXTRA_FEATURE_STATUS | extraFeatureStatus | settings.ts | 1 |
| 0xF007 | SET_EQ_STATUS | — | — | — |
| 0xF008 | SET_HIGH_VOLUME_GAIN_LEVEL | — | — | — |
| 0xF00A | SET_UTC_TIME | utcTime | — | 1 |
| 0xF00B | SET_AUTO_POWER_OFF_TIME | — | settings.ts | 1 |
| 0xF00D | SET_BOX_LED_COLOR | — | settings.ts | — |
| 0xF00E | SET_NOISE_REDUCTION_CONFIGURATION | — | — | — |
| 0xF00F | SET_CURRENT_NOISE_REDUCTION | noiseReduction | settings.ts | 1 |
| 0xF010 | SET_EQ_MODE | eQMode, eqMode | presets.ts | 1 |
| 0xF011 | SET_PERSONALIZED | personalizedAnc | audioOptions.ts | 2 |
| 0xF012 | SET_CALIBRATION | calibration | — | 1 |
| 0xF013 | SET_CALIBRATION_FORCE | — | — | 1 |
| 0xF014 | SET_LEAK_DETECT | — | session.ts | 2 |
| 0xF015 | SET_MIMI_ENABLE | mimiSwitch | audioOptions.ts | — |
| 0xF016 | SET_MIMI_INTENSITY | mimiIntensity | settings.ts | — |
| 0xF017 | SET_MIMI_PRESET_PAYLOAD | mimiPresetPayLoad | — | — |
| 0xF018 | SET_MIMI_PRESET_ID | mimiPreset | — | — |
| 0xF019 | SET_3D_SOUND | thirdSound | — | — |
| 0xF01A | SET_DUAL_ENABLE | dual | settings.ts | 2 |
| 0xF01B | SET_CONNECT_DEVICE | — | multipoint.ts | 1 |
| 0xF01C | SET_LHDC_COMMANDS | LHDC, lhdc | audioOptions.ts | 1 |
| 0xF01D | SET_DIRAC_OPTEO_EQ | diracOpteoEQ | settings.ts, presets.ts | 1 |
| 0xF040 | SET_LAG_MODE | lagMode | settings.ts | 1 |
| 0xF041 | SET_CUSTOM_EQ, SET_SIMPLE_CUSTOM_EQ | customEQValue, simpleCustomEQ | settings.ts | 1 |
| 0xF042 | SET_ADAPTIVE_EQ | — | — | — |
| 0xF04F | SET_ADVANCE_CUSTOM_EQ_MODE | advanceCustomEQMode | audioOptions.ts | 1 |
| 0xF050 | SET_ADVANCE_CUSTOM_EQ_VALUE | advanceCustomEQValue | settings.ts | 1 |
| 0xF051 | SET_BASS_BOOST | bassBoost, bassBoostSwitch, lowSoundSwitch | settings.ts | 1 |
| 0xF052 | SET_SPATIAL_AUDIO | spatialAudio, spatialAudioSwitch | audioOptions.ts | 1 |
| 0xF053 | SET_FIR_ANC_MODE | — | — | — |
| 0xF057 | SET_BASS_ENHANCER_MODE | — | — | — |
| 0xF058 | SET_SMART_FREE_MODE | smartFree | — | — |
| 0xF059 | SET_SMART_ANC_MODE | smartAnc | — | — |
| 0xF05A | SET_LE_SWITCH_MODEL | — | — | — |
| 0xF05B | SET_SYSTEM_AUDIO | — | — | — |
| 0xF062 | SET_ESSENTIAL_SAPCE_STATUS | — | — | — |
| 0xF069 | SET_DETAIL_ENHANCEMENT | detailEnhancement | audioOptions.ts | 1 |
| 0xF06C | SET_THIRD_DRIVER_ADVANCE_CUSTOM_EQ_MODE | thirdDriverAdvanceCustomEQMode | — | 1 |
| 0xF06D | SET_THIRD_DRIVER_ADVANCE_CUSTOM_EQ_VALUE | thirdDriverAdvanceCustomEQValue | — | 1 |
| 0xF075 | SET_SCENARIO_MODE | scenarioMode | audioOptions.ts | 1 |
| 0xF076 | SET_XX_MODE_C | setSoundModeNormal | audioOptions.ts | 1 |

## Android dependencies

The generated bridge classes expose at least 228 selected method names in 28 interfaces. Some are callbacks, others require platform services. This index omits sensitive and maintenance paths.

| Interface | Selected methods |
| --- | --- |
| AiCoachHostApi | generate, getReleaseVersion, set, setLeave |
| AudioApi | dispose, getState, pause, play, resume, setVolume, stop |
| AudioEvents | onPlaybackCompleted, onPlaybackError |
| AudiodoFlutterApi | audioProfileChanged, audiodoSpatialStateChanged, audiodoStatusChanged, calibrationProgressChanged, calibrationStatusChanged |
| AudiodoHostApi | answer, applySpatialSettings, connect, connectStatus, disconnect, getSpatialSnapshot, pauseCalibration, profile, resumeCalibration, setup, startCalibration, stopCalibration |
| EqExplorerApi | dismissDetailPage, goToBannerWeb, goToEqDetail, importEq, reportEvent, share, showNativeToast |
| NTSyncHealthNativeChannel | notifySyncData |
| NTWhisperNativeApi | isUseNothingOS, transcribeAudio, transcribeAudioWithSdk |
| NewsFlutterApi | playStatusChanged, progressChanged |
| NewsHostApi | categorys, createThirdWidget, freshWidgetCategorys, isSupportModifyNothingWidget, isSupportQuickGesture, pause, play, playInfo, progress, save |
| NoiseLevelFlutterApi | noiseLevelStatusChanged, notifyFail |
| NoiseLevelHostApi | start, stop |
| NtAppCommonNativeApi | abandonAudioFocusRequest, backPreviousPage, getMediaAppIcon, getStorageBool, getSysLanguage, getVolume, isAppInstall, requestAudioFocus, setStorageBool, setVolume |
| NtBleFlutterApi | centralAdapterStateChanged, connectFail, connectStateChanged, getDialService, getEarNormalService, getEarSppService, getModelConfigs, getNormalService, getPairService, getWatchSppService, mtuSizeChanged, notifyBoundedState, notifyConnectedState, rssiChanged, scanResults, scanStateChanged, valueReceived |
| NtBleNativeApi | bindFinished, bluetoothEnable, callContentProvider, checkDeviceIsReset, clearGattCache, connect, connectSync, disconnect, disconnectByType, getA2dpConnectedDevices, getBleName, getBluetoothAlias, getBtBoundedDevices, getBtConnectedDevices, mtuSize, startDial, startNotify, startScan, stopDial, stopNotify, stopScan, turnOff, turnOffSpp, turnOn, turnOnSpp, unbindDevice, writeValue, writeValueSync |
| NtCaseBleFlutterApi | onCaseBleConnectionStateChanged, onCaseBleDataReceived |
| NtCaseBleHostApi | connect, connectionState, disconnect, gattIdentifier, linkedCaseMac, sendData |
| NtEarFlutterApi | addScore, getAncMsg, getEarMoreVolumeMode, getEarScenarioMode, getWatchBatteryInfo, hasDevices, importDevice, notifyConnectState, onSpeakerClassicConfirmRequired, queryFastPairId, reportEvent, setEarMoreVolumeModeOff, setEarScenarioModeOff, updateAudioDeviceType, updatePhoneSpatialAudio, updateProfilesInfo, updateRemoteRateInfo, updateSettingsHeaderInfo, updateSpatialInfo |
| NtEarNativeApi | checkUpdateTime, connectByOS, disconnectByOS, forgetByOS, forgetDevice, getAudioDeviceType, getDeviceInfo, getDeviceUniqueId, getEarDeviceData, getFastPairedIdByMac, getHeaderInfo, getMimiData, getPhoneSpatialAudio, getProfilesInfo, getRemoteConfigValue, getSpatialInfo, hasNewsWidget, isExtraDarkMode, isSGPTSelected, isShowVoiceAssistantTips, isSupportEssentialSpace, isSupportEssentialVoice, isSupportEssentialVoiceProtocol, isSupportGPT, isSupportNews, isVoiceAssistantInstalled, isVoiceAssistantSupported, nothingNewsPlay, notifyWatchBattery, setAudioDeviceType, setBluetoothAlias, setMiniEnable, setPhoneSpatialAudio, setPreviewMode, setProfileInfo, setSpatialInfo, startRecorderService, updateDeviceInfoList, updateEarInfo, updateGptSelected, updateWhiteListConfigs, withdrawConsent |
| NtMediaSessionFlutterApi | onActiveSessionChange, onMetaDataChange, onPlayStateChange |
| NtMediaSessionNativeApi | connectSession, destroy, getMediaIcon, getMediaSession, getRecentMedia, pausePlay, playMedia, playNext, playPrevious, resumePlay, seekTo, setUpWhiteList, setVolume, stopPlay, stopSeekTo |
| NtStereoPeerFlutterApi | onStereoPeerBleConnectionStateChanged, onStereoPeerScanFinished, onStereoPeerScanItem |
| NtStereoPeerHostApi | bleConnectionState, connectBle, disconnectBle, sendBleData, startScan, stopScan |
| NtSuperMicWalkTalkApi | getOutputDevice, notifySuperMicChange |
| NtSuperMicWalkTalkFlutterApi | getEnableSuperMicDevice, notifyOutputDeviceChange, switchSuperMic, switchWalkTalk |
| NtSyncHealthFlutterApi | getSyncData, updateDataById |
| SpotifyFlutterApi | onPlayerContextChange, onPlayerStateChange |
| SpotifyHostApi | connect, disconnect, getCurrentTrack, getImage, getPlayerContext, initialize, play, resume, seekTo, stop |

## Flutter references

The ARMv7 library contains 1353 distinct Dart path strings in the app namespace. The 71 method-like names below are hints for matching features to modules. They do not prove a specific command or packet structure.

`sendGetDND`, `sendGetDNDScheduled`, `sendGetDialSort`, `sendGetHealthMonitoringFrequencyParams`, `sendGetHealthParams`, `sendGetHealthSwitch`, `sendGetLBR`, `sendGetMoveReminder`, `sendGetQuickGestures`, `sendGetReminder`, `sendGetSleepMon`, `sendGetStandUpReminderV2`, `sendGetSwitchDial`, `sendGetWaterReminder`, `sendGetWaterReminderV2`, `sendGetWidgets`, `sendSetCrownShortcut`, `sendSetDND`, `sendSetDialSort`, `sendSetHealthMonitoringFrequencyParams`, `sendSetHealthParams`, `sendSetHealthSwitch`, `sendSetLBR`, `sendSetLengthSwitch`, `sendSetMoveReminder`, `sendSetQuickGestures`, `sendSetReminder`, `sendSetSleepMon`, `sendSetStandUpReminderV2`, `sendSetSwitchDial`, `sendSetTmpSwitch`, `sendSetUserInfo`, `sendSetWaterReminder`, `sendSetWaterReminderV2`, `sendSetWidgets`, `tryGetActiveScoreDayReport`, `tryGetAlarmClock`, `tryGetContactsList`, `tryGetCycles`, `tryGetDrinkReminder`, `tryGetHealthIntervalParams`, `tryGetHealthMonitoringFrequencyParams`, `tryGetHealthParams`, `tryGetHealthSwitch`, `tryGetMotion`, `tryGetMoveReminder`, `tryGetMovementLinkage`, `tryGetQuickReplyList`, `tryGetRecentHeartRate`, `tryGetSleepGoal`, `tryGetSportRecognition`, `tryGetSportSort`, `tryGetWorldClock`, `trySendGetSleepMon`, `trySendSetSleepMon`, `trySetAlarmClock`, `trySetContactsList`, `trySetCycleCardDisplay`, `trySetCycleCardDisplayNotSession`, `trySetCycles`, `trySetCyclesNotify`, `trySetHealthMonitoringFrequencyParams`, `trySetHealthParams`, `trySetHealthSwitch`, `trySetLatLng`, `trySetQuickReplyList`, `trySetSleepGoal`, `trySetSportGoal`, `trySetSportRecognition`, `trySetSportSort`, `trySetWorldClock`
