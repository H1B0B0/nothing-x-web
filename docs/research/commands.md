# Android command index

The analysis found 124 distinct audio command and event numbers under 126 symbolic names. Of those numbers, 45 occur as hexadecimal literals in the four web Bluetooth files checked. This is a source cross-reference. A literal can be a read, a notification handler, a write or an unused constant. It cannot establish compatibility by itself.

The following web values are outside the selected Android constants and need independent evidence such as Ear (web) or a response from the device. 0xC05A, 0xC05E, 0xC05F, 0xC060, 0xC064, 0xC067, 0xF05C, 0xF05F, 0xF060, 0xF061, 0xF065, 0xF068.

## Audio

| Number | Android names | Builder methods | Web files |
| --- | --- | --- | --- |
| 0xC001 | GET_PROTOCOL_VERSION | — | — |
| 0xC002 | GET_FIND_EAR_STATE | — | — |
| 0xC003 | GET_REMOTE_MTU | — | — |
| 0xC004 | GET_REMOTE_VID | — | — |
| 0xC005 | GET_REMOTE_DEVICE_IDENTIFICATION | — | — |
| 0xC006 | GET_REMOTE_CONFIGURATION | remoteConfiguration | — |
| 0xC007 | GET_REMOTE_BATTERY_LEVEL | battery | settings.ts, session.ts |
| 0xC009 | GET_SUPPORTED_GESTURE | — | — |
| 0xC00A | GET_EARPHONE_STATUS | earphoneStatus | — |
| 0xC00B | GET_REMOTE_EXTRA_VERSION_CODE | — | — |
| 0xC00C | GET_REMOTE_COLOR_ID | remoteColor | settings.ts |
| 0xC00D | GET_SUPPORTED_FEATURE | supportFeature | settings.ts |
| 0xC00E | GET_EXTRA_FEATURE_STATUS | extraFeatureStatus | settings.ts |
| 0xC00F | GET_EQ_ID | — | — |
| 0xC010 | GET_HIGH_VOLUME_GAIN_LEVEL | — | — |
| 0xC011 | GET_AUTO_POWER_OFF_TIME | — | — |
| 0xC013 | GET_EARPHONE_CONNECTED_STATUS | — | — |
| 0xC014 | GET_VOLUME | — | — |
| 0xC015 | GET_CODEC_CAPABILITY | — | — |
| 0xC016 | GET_MANUFACTURE | — | — |
| 0xC017 | GET_BOX_LED_COLOR | — | settings.ts |
| 0xC018 | GET_KEY_CONFIGURATION | keyConfiguration | settings.ts |
| 0xC019 | GET_DEVICE_WORKING_STATUS | — | — |
| 0xC01C | GET_DEVICE_MODEL | deviceModel | settings.ts |
| 0xC01D | GET_NOISE_REDUCTION_CONFIGURATION | — | — |
| 0xC01E | GET_CURRENT_NOISE_REDUCTION | noiseReduction | settings.ts |
| 0xC01F | GET_EQ_MODE | eQMode, eqMode | settings.ts, models.ts |
| 0xC020 | GET_PERSONALIZED_ANC | personalizedAnc | audioOptions.ts |
| 0xC021 | GET_PERSONALIZED_NOISE_VALUE | — | — |
| 0xC022 | GET_MIMI_ENABLE | mimiSwitch | audioOptions.ts |
| 0xC023 | GET_MIMI_INTENSITY | mimiIntensity | — |
| 0xC024 | GET_MIMI_PRESET_ID | mimiPreset | — |
| 0xC025 | GET_MIMI_FITTING_TECH_LEVEL | mimiFetchLevel | — |
| 0xC026 | GET_3D_MODE | thirdSound | — |
| 0xC027 | GET_DUAL_ENABLE | dual | settings.ts |
| 0xC028 | GET_DUAL_DEVICE_LIST | — | — |
| 0xC029 | GET_LHDC_COMMANDS | LHDC, lhdc | audioOptions.ts |
| 0xC03D | GET_SUPPORTED_NOTIFICATION | — | — |
| 0xC03E | GET_REGISTERED_NOTIFICATION | — | — |
| 0xC03F | GET_HOST_UTC_TIME | utcTime | — |
| 0xC041 | GET_HOST_LAG_MODE | lagMode | settings.ts |
| 0xC042 | GET_HOST_VERSION_DEVICE | — | settings.ts, session.ts |
| 0xC043 | GET_ADAPTIVE_EQ_MODE | — | — |
| 0xC044 | GET_CUSTOM_EQ_VALUE, GET_SIMPLE_CUSTOM_EQ | customEQValue, simpleCustomEQ | settings.ts, session.ts |
| 0xC04C | GET_ADVANCE_CUSTOM_EQ_MODE | advanceCustomEQMode | audioOptions.ts |
| 0xC04D | GET_ADVANCE_CUSTOM_EQ_VALUE | advanceCustomEQValue | settings.ts, session.ts |
| 0xC04E | GET_BASS_BOOST | bassBoost, bassBoostSwitch, lowSoundSwitch | settings.ts |
| 0xC04F | GET_SPATIAL_AUDIO | spatialAudio, spatialAudioSwitch | audioOptions.ts |
| 0xC050 | GET_DIRAC_OPTEO_EQ | diracOpteoEQ | settings.ts, models.ts |
| 0xC051 | GET_ANC_FIR_MODE | — | — |
| 0xC053 | GET_BASS_ENHANCER_MODE | — | — |
| 0xC054 | GET_SMART_FREE_MODE | smartFree | — |
| 0xC055 | GET_SMART_ANC_MODE | smartAnc | — |
| 0xC056 | GET_LE_SWITCH | — | — |
| 0xC057 | GET_SYSTEM_AUDIO | — | — |
| 0xC058 | GET_HEADTRACK_START | — | — |
| 0xC059 | GET_LE_AUDIO_CONNECT_MODE | — | — |
| 0xC05C | GET_BOX_VERSION | — | — |
| 0xC062 | GET_MUTUALLY_EXCLUSIVE | mutuallyExclusive | — |
| 0xC063 | GET_SKY_WALK_SUPPORT | — | — |
| 0xC068 | GET_STUDIO_MODE | studioMode | settings.ts, audioOptions.ts |
| 0xC069 | GET_DETAIL_ENHANCEMENT | detailEnhancement | — |
| 0xC06C | GET_THIRD_DRIVER_ADVANCE_CUSTOM_EQ_MODE | thirdDriverAdvanceCustomEQMode | — |
| 0xC06D | GET_THIRD_DRIVER_ADVANCE_CUSTOM_EQ_VALUE | thirdDriverAdvanceCustomEQValue | — |
| 0xC071 | GET_SCENARIO_MODE | scenarioMode | audioOptions.ts |
| 0xC072 | GET_XX_MODE_C | soundMode | — |
| 0xE001 | EVENT_BATTERY_CHANGED | — | settings.ts |
| 0xE002 | EVENT_DEVICE_STATUS_CHANGED | — | — |
| 0xE003 | EVENT_NOISE_REDUCTION_LEVEL_CHANGED | — | settings.ts |
| 0xE005 | EVENT_GAME_MODE_CHANGED | — | — |
| 0xE006 | EVENT_DUAL_DEVICE_SWITCH_STATE | — | — |
| 0xE009 | EVENT_WORKING_STATUS_CHANGE | — | — |
| 0xE00B | EVENT_LED_COLOR_SYNC_NOTIFICATION | — | — |
| 0xE00C | EVENT_PERSONALIZE_SYNC_NOTIFICATION | — | — |
| 0xE00D | EVENT_TIP_FIT_RESULT | — | settings.ts |
| 0xE00E | EVENT_DUAL_DEVICE_CONNECT_STATE | — | — |
| 0xE014 | EVENT_MAGIC_BUTTON | — | — |
| 0xE015 | EVENT_HEAD_TRACK | — | — |
| 0xE016 | EVENT_LE_AUDIO_CONNECT | — | — |
| 0xE018 | EVENT_RECORDING | — | — |
| 0xE01C | EVENT_STUDIO_MODE | — | settings.ts |
| 0xF002 | SET_WHERE_AM_I | whereAmI | — |
| 0xF003 | SET_KEY_CONFIGURATION | keyConfiguration | settings.ts |
| 0xF004 | SET_EXTRA_FEATURE_STATUS | extraFeatureStatus | settings.ts |
| 0xF007 | SET_EQ_STATUS | — | — |
| 0xF008 | SET_HIGH_VOLUME_GAIN_LEVEL | — | — |
| 0xF00A | SET_UTC_TIME | utcTime | — |
| 0xF00B | SET_AUTO_POWER_OFF_TIME | — | — |
| 0xF00D | SET_BOX_LED_COLOR | — | settings.ts |
| 0xF00E | SET_NOISE_REDUCTION_CONFIGURATION | — | — |
| 0xF00F | SET_CURRENT_NOISE_REDUCTION | noiseReduction | settings.ts |
| 0xF010 | SET_EQ_MODE | eQMode, eqMode | models.ts |
| 0xF011 | SET_PERSONALIZED | personalizedAnc | audioOptions.ts |
| 0xF012 | SET_CALIBRATION | calibration | — |
| 0xF013 | SET_CALIBRATION_FORCE | — | — |
| 0xF014 | SET_LEAK_DETECT | — | session.ts |
| 0xF015 | SET_MIMI_ENABLE | mimiSwitch | audioOptions.ts |
| 0xF016 | SET_MIMI_INTENSITY | mimiIntensity | — |
| 0xF017 | SET_MIMI_PRESET_PAYLOAD | mimiPresetPayLoad | — |
| 0xF018 | SET_MIMI_PRESET_ID | mimiPreset | — |
| 0xF019 | SET_3D_SOUND | thirdSound | — |
| 0xF01A | SET_DUAL_ENABLE | dual | settings.ts |
| 0xF01B | SET_CONNECT_DEVICE | — | — |
| 0xF01C | SET_LHDC_COMMANDS | LHDC, lhdc | audioOptions.ts |
| 0xF01D | SET_DIRAC_OPTEO_EQ | diracOpteoEQ | models.ts |
| 0xF040 | SET_LAG_MODE | lagMode | settings.ts |
| 0xF041 | SET_CUSTOM_EQ, SET_SIMPLE_CUSTOM_EQ | customEQValue, simpleCustomEQ | settings.ts |
| 0xF042 | SET_ADAPTIVE_EQ | — | — |
| 0xF04F | SET_ADVANCE_CUSTOM_EQ_MODE | advanceCustomEQMode | audioOptions.ts |
| 0xF050 | SET_ADVANCE_CUSTOM_EQ_VALUE | advanceCustomEQValue | settings.ts |
| 0xF051 | SET_BASS_BOOST | bassBoost, bassBoostSwitch, lowSoundSwitch | settings.ts |
| 0xF052 | SET_SPATIAL_AUDIO | spatialAudio, spatialAudioSwitch | audioOptions.ts |
| 0xF053 | SET_FIR_ANC_MODE | — | — |
| 0xF057 | SET_BASS_ENHANCER_MODE | — | — |
| 0xF058 | SET_SMART_FREE_MODE | smartFree | — |
| 0xF059 | SET_SMART_ANC_MODE | smartAnc | — |
| 0xF05A | SET_LE_SWITCH_MODEL | — | — |
| 0xF05B | SET_SYSTEM_AUDIO | — | — |
| 0xF062 | SET_ESSENTIAL_SAPCE_STATUS | — | — |
| 0xF069 | SET_DETAIL_ENHANCEMENT | detailEnhancement | — |
| 0xF06C | SET_THIRD_DRIVER_ADVANCE_CUSTOM_EQ_MODE | thirdDriverAdvanceCustomEQMode | — |
| 0xF06D | SET_THIRD_DRIVER_ADVANCE_CUSTOM_EQ_VALUE | thirdDriverAdvanceCustomEQValue | — |
| 0xF075 | SET_SCENARIO_MODE | scenarioMode | audioOptions.ts |
| 0xF076 | SET_XX_MODE_C | setSoundModeNormal | — |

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
