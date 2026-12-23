"""Offline interop inventory. Reads Nothing X 3.10.7 Android data without running it.

Usage: python3 scripts/research/inventory.py path/to/base.apk > inventory.json
The optional catalogue export records regional coverage and platform dependencies.
"""
import argparse
import hashlib
import json
from pathlib import Path
import zipfile

BASE_DIGEST = "93d62a6a3764e779933947542f590db2a0ae100d265bb2fd85f74b5129260f82"
CONFIG = "assets/flutter_assets/assets/config/"

# Explicitly count user-facing capabilities. Exclude transport details, display
# dimensions, bit widths, timeouts, revision limits and negative flags.
AUDIO = """eq ancLevel noiseReduction advancedEq customEQ findDevice
dualConnection dualConnectionDelete personalizedAnc earTipFitTest highQualityAudio
mimi ultraBass earDetection spatialAudio diracOpteoSupport smartKnob adapterVolume
supportExplore magicButton audiodo powerOffTime essentialSync superMic
callTransparency walkieTalkieMode transparencyModeCalibration recording selfCheckTool
clipSmartDial longPowerMode supportLeakageProtection supportMoreVolumeMode supportStudio
supportAuracast supportMiddleEq supportSoundMode supportStereMode supportPartyMode
isEssentialNote controls lowLagMode""".split()
WATCH = """dial commonSports healthMonitoring healthReminder callReminder
appNotification alarms chatGPT widgets reminder frequentContacts quickReply
workoutDetection wakeOn dnd musicPlayback weatherUpdate worldClock findDevice
exerciseReport todayActivities heartRate bloodOxygen sleep stress cycles activeScore
trainingLoad maxOxy epo goal length weight temperature hour24 healthInfo healthInterval
aiDial calendarSync notification sleepAdvance heartRateInterval dndScheduled aiRecording
videoDial aiCrownShortcut quickGestures aiCoach cyclesSwitch sleepSwitch sleepMode""".split()


def read_profiles(apk):
    def read(name):
        return json.loads(apk.read(CONFIG + name + ".json"))

    audio = read("ear_white_list")
    watch = read("watch_white_list")
    profiles = {row["id"]: row["configs"] for row in audio}
    profiles.update({row["modeId"]: row["config"] for row in watch})
    skus = {model: set() for model in profiles}
    for market in ("devices_info_list", "devices_info_list_cn"):
        for row in read(market)["deviceSkuResps"]:
            product = row["deviceSpu"]
            model = product["model"] if product["type"] == "watch" else product["modelId"]
            skus[model].add(row["fastPairId"])
    return profiles, skus, {w["modeId"]: w["modelId"] for w in watch}


def slot_key(slot, group):
    # Call actions are nested under the media gesture but use their own button.
    button = group["callControlsButton"] if group.get("isDefaultCallControls") else slot["button"]
    return f"{slot['deviceType']}.{button}.{slot['gesture']}"


def action_details(config):
    details = []
    for group in config.get("controls", {}).get("earGestureGroups", []):
        for slot in group.get("gestures", []):
            for group_ops in slot.get("operationGroups", []):
                key = slot_key(slot, group_ops)
                for op in group_ops["operations"]:
                    details.append({
                        "slot": key, "gesture": slot.get("gestureNameKey"),
                        "context": group_ops.get("groupName", ""),
                        "operation": op["operation"], "labels": op.get("operationDescKey", []),
                        "custom": bool(slot.get("isCustom") and op.get("isCustom")),
                        "platform": op.get("supportPlatform"),
                    })
    return details


def actions(config):
    records = {}
    groups = config.get("controls", {}).get("earGestureGroups", [])
    for group in groups:
        for slot in group.get("gestures", []):
            if not slot.get("isCustom"):
                continue
            for operations in slot.get("operationGroups", []):
                key = slot_key(slot, operations)
                for op in operations["operations"]:
                    # Platform-specific choices and submenus are not generic commands.
                    if op.get("isCustom") and not op.get("supportPlatform") and op["operation"] > 0:
                        records.setdefault(key, set()).add(op["operation"])
    return {k: sorted(v) for k, v in records.items()}


def regional_index(apk):
    """Review bundled accessory assets for platform and regional dependencies."""
    def read(name):
        return json.loads(apk.read(CONFIG + name + ".json"))

    index = {}
    for market, suffix in (("global", ""), ("china", "_cn")):
        products = read("devices_info_list" + suffix)["deviceSkuResps"]
        models = {}
        for record in products:
            product = record["deviceSpu"]
            code = product["model"] if product["type"] == "watch" else product["modelId"]
            row = models.setdefault(code, {})
            fields = ("fastPairId", "colorId", "androidVersion", "iosVersion", "status")
            row.setdefault("products", []).append({k: record.get(k) for k in fields})
        for category in ("control", "tutorial"):
            for record in read(f"ear_{category}_list{suffix}"):
                row = models.setdefault(record["modelId"], {})
                counts = row.setdefault(category, {})
                for item in record.get("attachments", []):
                    for key in ("isNothingPhone", "isAndroidPhone", "isIosPhone"):
                        counts[key] = counts.get(key, 0) + int(bool(item.get(key)))
        for record in read("ear_guide_list" + suffix):
            models.setdefault(record["mode_id"], {})["hasGuide"] = True
        index[market] = models
    fields = ("appName", "canPlayByMediaId", "needMember")
    index["magicButton"] = [{k: row.get(k) for k in fields}
                            for row in read("magic_button_white_list")]
    return index


def inventory(base, catalogue=None):
    with base.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != BASE_DIGEST:
            raise SystemExit("Unexpected base APK. Review the schema before changing the version pin.")
    with zipfile.ZipFile(base) as apk:
        profiles, skus, codes = read_profiles(apk)
        if catalogue:
            with catalogue.open("x", encoding="utf-8") as file:
                json.dump(regional_index(apk), file, sort_keys=True, indent=2)
    rows = {}
    for model, rules in profiles.items():
        variants = []
        for config in rules:
            features = WATCH if model in codes else AUDIO
            values = {k: int(config[k]) if isinstance(config[k], int) else 1
                      for k in features if config.get(k)}
            bounds = {k: config[k] for k in ("minFirmware", "maxFirmware", "maxVersion", "otherVersion") if config.get(k)}
            protocols = {k: v for k, v in config.items() if k.endswith("Protocol") and model in codes}
            flags = ("diracOpteo", "dualConnectionReboot", "mutuallyExclusive", "spaceOrAdvance",
                     "spatialUltraBassExclusive", "exclusiveSpaceNightEq", "advancedEqTotalGain",
                     "ultraBassType", "testFitDuration", "buttonPosition", "useAudiodoSpatial",
                     "notUsePhoneSpatial", "maxForecastDays", "dialHeight", "dialWidth",
                     "dialThumbWidth", "dialThumbHeight", "syncAppArea")
            constraints = {k: config[k] for k in flags if k in config}
            if isinstance(config.get("customEQ"), dict):
                constraints["customEQ"] = {k: v for k, v in config["customEQ"].items()
                                           if isinstance(v, (int, float))}
            if "isShowFindDevice" in config:
                constraints["isShowFindDevice"] = config["isShowFindDevice"]
            variants.append({"limits": bounds, "capabilities": values, "buttons": actions(config),
                             "operations": action_details(config), "protocols": protocols,
                             "parameters": constraints})
        rows[model] = {"ids": sorted(skus[model]), "watchCode": codes.get(model), "rules": variants}
    return rows


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base", type=Path)
    parser.add_argument("--catalogue", type=Path, help="New regional catalogue JSON file")
    args = parser.parse_args()
    print(json.dumps(inventory(args.base, args.catalogue), sort_keys=True, indent=2))
