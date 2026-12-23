"""Index interoperability evidence in a JADX tree and the matching ARMv7 split.

Prints identifiers and counts only. No Android code is executed or copied.
"""
import hashlib
import json
from pathlib import Path
import re
import sys
import zipfile
import arm

LIB_DIGEST = "ec5efb38b5d1a406151da978793b07eab5cb8c26e5999ce8488145765030deea"


def flutter_index(split):
    with zipfile.ZipFile(split) as apk:
        app = apk.read("lib/armeabi-v7a/libapp.so")
    if hashlib.sha256(app).hexdigest() != LIB_DIGEST:
        sys.exit("Unexpected Flutter library. Review the build before indexing it.")
    paths = sorted({m.decode() for m in re.findall(
        rb"package:flutter_nothing_link/([A-Za-z0-9_./-]+\.dart)", app)})
    modules = {}
    for path in paths:
        if path.startswith(("src/page/", "src/base/bluetooth/")) and not re.search("firmware|/ota|/ble_connection_auth",path):
            parts = path.split("/")
            prefix = "/".join(parts[:min(5, len(parts)-1)])
            modules[prefix] = modules.get(prefix, 0) + 1
    # Method-like strings are evidence of names only. They are not wire opcodes.
    names = set()
    for match in re.finditer(rb"(?<![a-zA-Z0-9_])((?:send|try|trySend)(?:Get|Set)[A-Z][A-Za-z0-9]{2,64})(?![A-Za-z0-9_])", app):
        name = match[1].decode().removesuffix("ButSessionIsNull")
        if not re.search("Auth|Key|Logs|Ota|Firmware|Token|Password", name, re.I):
            names.add(name)
    return dict(**arm.index(app), pathCount=len(paths), modules=modules, operationHints=sorted(names),
                bluetoothModules=[p for p in paths if p.startswith(("src/base/bluetooth/ear/", "src/base/bluetooth/watch/"))
                                  and not re.search("auth|/ota|firmware|password|/debug", p, re.I)])


def android_index(sources):
    root = sources / "com/nothing"
    bridges = {}
    for file in sorted((root / "generate").glob("*.java")):
        for api, method in re.findall(r'dev\.flutter\.pigeon\.\w+\.(\w+)\.(\w+)', file.read_text()):
            if not re.search("Login|Logout|Auth|Token|Password|Ota|Upload|Debug|EventTrack|Secret|Key|Log|Firmware", method, re.I):
                bridges.setdefault(api, set()).add(method)

    def constants(path, prefix):
        text = (root / "base/protocol" / path).read_text()
        return {name: f"0x{int(num):04X}" for name, num in re.findall(
            r"static final int (\w+) = (\d+);", text)
                if name.startswith(prefix) and not re.search(
                    "OTA|UPGRADE|LOG_|_RESET|FACTORY|DEBUG|TEST_MODE|ACTIVATED|COMMANDS$|_FILE", name.replace("LHDC_COMMANDS","LHDC"))}

    commands = constants("constant/ProtocolConstant.java", ("GET_", "SET_", "EVENT_"))
    extensions = (root / "core/ext/TWSDeviceExtKt.java").read_text()
    for name, value in re.findall(r"static final int ((?:GET|SET)_\w+) = (\d+);", extensions):
        commands[name] = f"0x{int(value):04X}"

    # Link the command pairs through their builder, including numeric literals
    # that JADX inlines. Keep overloads together. Never evaluate the Java.
    builders = {}
    for method, block in re.findall(r"TWSDeviceBuilder (\w+)\([^\n]*\) \{(.*?)\n    \}", extensions, re.S):
        if re.search("debug|upgrade|firmware|ota", method, re.I):
            continue
        for direction, symbol in re.findall(r"\.(getCommand|setGetCommand|setCommand|setSetCommand)\((?:[\w.]+\.)?(\w+)\);", block):
            value = f"0x{int(symbol):04X}" if symbol.isnumeric() else commands.get(symbol)
            if value and value in commands.values():
                key = "read" if direction in ("getCommand", "setGetCommand") else "write"
                item = builders.setdefault(method, {})
                if key in item and item[key] != value:
                    raise ValueError(f"Conflicting {key} for {method}")
                item[key] = value

    return dict(bridges={k: sorted(v) for k, v in bridges.items()},
                audioConstants=commands, audioBuilders=builders,
                audioFeatureBits=constants("entity/DeviceSupportFeature.java", "FEATURE_"))


if __name__ == "__main__":
    sources, split = map(Path, sys.argv[1:])
    print(json.dumps({"android": android_index(sources), "flutter": flutter_index(split)},
                     sort_keys=True, indent=2))
