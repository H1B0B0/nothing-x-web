#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ "$(uname -s)" != Darwin ]; then
  echo "macOS 13+ required." >&2
  exit 1
fi
if ! xcode-select -p >/dev/null 2>&1; then
  echo "Installe les outils Apple avec xcode-select --install puis relance ce script." >&2
  exit 1
fi
out="${1:-$HOME/Applications}"
app="$out/Nothing X Menu.app"
if [ -e "$app" ]; then
  echo "Quitte le menu et déplace l’ancienne version de $app avant de réinstaller." >&2
  exit 1
fi
mkdir -p "$out"
temp=$(mktemp -d "$out/.nxw.XXXXXXXX")
trap 'rm -rf "$temp"' EXIT
bundle="$temp/Nothing X Menu.app"
mkdir -p "$bundle/Contents/MacOS"
plutil -lint Info.plist
cp Info.plist "$bundle/Contents/"
xcrun swiftc -swift-version 5 -target "$(uname -m)-apple-macosx13.0" -O \
  State.swift Bridge.swift Meter.swift main.swift -o "$bundle/Contents/MacOS/NothingXMenu"
codesign --force --sign - "$bundle"
codesign --verify --strict "$bundle"
mv "$bundle" "$app"
echo "$app"
if [ "$#" = 0 ]; then open "$app"; fi
