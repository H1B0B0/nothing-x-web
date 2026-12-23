// Audit numeric references in the Bluetooth layer without sending any commands.
import { readFileSync, writeFileSync } from "node:fs"
const read = (path) => readFileSync(path, "utf8")
const { android, flutter } = JSON.parse(read(process.argv[2]))
const paths = ["settings.ts", "session.ts", "audioOptions.ts", "models.ts"]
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
const extra = allWeb.filter((v) => !commands.has(v)).sort()
const builders = Object.entries(android.audioBuilders)
const bridges = Object.entries(android.bridges)
const md = [
  "# Android command index",
  "",
  `The analysis found ${commands.size} distinct audio command and event numbers under ${Object.keys(android.audioConstants).length} symbolic names. Of those numbers, ${matched.length} occur as hexadecimal literals in the four web Bluetooth files checked. This is a source cross-reference. A literal can be a read, a notification handler, a write or an unused constant. It cannot establish compatibility by itself.`,
  "",
  `The following web values are outside the selected Android constants and need independent evidence such as Ear (web) or a response from the device. ${extra.join(", ")}.`,
  "",
  "## Audio",
  "",
  "| Number | Android names | Builder methods | Web files |",
  "| --- | --- | --- | --- |",
  ...rows.map(
    (value) =>
      `| ${value} | ${commands.get(value).join(", ")} | ${
        builders
          .filter(([, entry]) => Object.values(entry).includes(value))
          .map(([name]) => name)
          .join(", ") || "—"
      } | ${hits(value).join(", ") || "—"} |`,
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
