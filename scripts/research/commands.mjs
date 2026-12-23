// Audit numeric references in the Bluetooth layer without sending any commands.
import { readFileSync, writeFileSync } from "node:fs"
const read = (path) => readFileSync(path, "utf8")
const { android, flutter } = JSON.parse(read(process.argv[2]))
const paths = [
  "settings.ts",
  "session.ts",
  "finder.ts",
  "multipoint.ts",
  "audioOptions.ts",
  "models.ts",
  "presets.ts",
]
const sources = paths.map((path) => [
  path,
  new Set(
    [...read("src/device/" + path).matchAll(/\b0x([a-f0-9]{4})\b/gi)].map(
      (m) => "0x" + m[1].toUpperCase(),
    ),
  ),
])
const commands = new Map()
for (const [name, value] of Object.entries(android.audioConstants)) {
  if (!commands.has(value)) commands.set(value, [])
  commands.get(value).push(name)
}
const hits = (value) => sources.filter(([, nums]) => nums.has(value)).map(([file]) => file)
const rows = [...commands.keys()].sort()
const matched = rows.filter((v) => hits(v).length)
const allWeb = [...new Set(sources.flatMap(([, nums]) => [...nums]))].filter((v) => /^0x[CEF]/.test(v))
// C000 is the diagnostic range boundary in session.ts, never a request.
const extra = allWeb.filter((v) => v !== "0xC000" && !commands.has(v)).sort()
const builders = Object.entries(android.audioBuilders)
const bridges = Object.entries(android.bridges)
const watch = Object.entries(flutter.watchSites)
const audio = Object.keys(flutter.audioSites)
const observed = extra.filter((v) => audio.includes(v))
const md = [
  "# Android command index",
  "",
  `The analysis found ${commands.size} distinct audio command and event numbers under ${Object.keys(android.audioConstants).length} symbolic names. Of those numbers, ${matched.length} occur as hexadecimal literals in the ${paths.length} web Bluetooth files checked. This is a source cross-reference. A literal can be a read, a notification handler, a write or an unused constant. It cannot establish compatibility by itself.`,
  "",
  `Of ${extra.length} additional values in the web client, ${observed.length} also occur at candidate command sites in the ARMv7 Flutter build. These require independent semantic checks. The DEX constants alone do not describe them.`,
  "",
  "## ARMv7 cross-check",
  "",
  `The pinned library contains ${audio.length} distinct immediate values in the selected audio ranges followed by a direct call to one of two shared routines within 13 instructions. This is a structural match. It does not prove that the argument reaches the call unchanged, that the command is enabled, or that its payload is valid on every product.`,
  "",
  "| Additional web value | ARM instruction offsets | Web files |",
  "| --- | --- | --- |",
  ...extra.map((k) => `| ${k} | ${flutter.audioSites[k]?.join(", ") ?? "—"} | ${hits(k).join(", ")} |`),
  "",
  "## Watch frame construction",
  "",
  `The analysis matched ${watch.length} distinct command pairs to constant F5 constructors. Each site sets the header, family, fragment count, index and command in the same object. The first field is the command family. The second distinguishes operations. Offsets refer to the uncompressed ARMv7 libapp.so in this build.`,
  "",
  "Labels combine [Android builder observations](planner-v7.md), [sensor formats](history-v7.md), [Gadgetbridge](https://gadgetbridge.org/gadgets/wearables/nothing/) and the [Watch Pro 2 protocol notes](https://github.com/joshuapassos/CMF-Watch-Pro-2-BLE-Protocol). The code is shared across devices. A match does not establish support on a particular model, the body format or authority to use a private service. No watch writes are made by this analysis.",
  "",
  "| Pair | Likely operation | ARM instruction offsets |",
  "| --- | --- | --- |",
  ...watch.map(([pair, entry]) => `| ${pair} | ${entry.label} | ${entry.offsets.join(", ")} |`),
  "",
  "## Audio",
  "",
  "| Number | Android names | Builder methods | Web files | ARM sites |",
  "| --- | --- | --- | --- | --- |",
  ...rows.map(
    (value) =>
      `| ${value} | ${commands.get(value).join(", ")} | ${
        builders
          .filter(([, entry]) => Object.values(entry).includes(value))
          .map(([name]) => name)
          .join(", ") || "—"
      } | ${hits(value).join(", ") || "—"} | ${flutter.audioSites[value]?.length ?? "—"} |`,
  ),
  "",
  "## Android dependencies",
  "",
  `The generated bridge classes expose at least ${bridges.reduce((n, [, methods]) => n + methods.length, 0)} selected method names in ${bridges.length} interfaces. Some are callbacks, others require platform services. This index omits sensitive and maintenance paths.`,
  "",
  "| Interface | Selected methods |",
  "| --- | --- |",
  ...bridges.map(([api, methods]) => `| ${api} | ${methods.join(", ")} |`),
  "",
  "## Flutter references",
  "",
  `The ARMv7 library contains ${flutter.pathCount} distinct Dart path strings in the app namespace. The ${flutter.operationHints.length} method-like names below are hints for matching features to modules. They do not prove a specific command or packet structure.`,
  "",
  flutter.operationHints.map((k) => "`" + k + "`").join(", "),
  "",
]
writeFileSync("docs/research/commands.md", md.join("\n"))
console.log({ commands: commands.size, matched: matched.length, extra })
