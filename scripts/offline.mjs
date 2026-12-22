import { readdir, readFile, writeFile } from "node:fs/promises"
import { createHash } from "node:crypto"

const files = (await readdir("dist", { recursive: true, withFileTypes: true }))
  .filter(
    (entry) =>
      entry.isFile() && entry.name !== "sw.js" && !/\.(?:jpg|xml)$|^robots\.txt$/.test(entry.name),
  )
  .map((entry) => entry.parentPath.replaceAll("\\", "/") + "/" + entry.name)
  .sort()
const digest = createHash("sha256")
const template = await readFile("scripts/worker.js", "utf8")
digest.update(template)
for (const file of files) digest.update(file).update(await readFile(file))
const assets = files.map((file) => file.slice("dist".length))
const header =
  "const cacheName='nothing-x-" +
  digest.digest("hex").slice(0, 16) +
  "'\nconst assets=" +
  JSON.stringify(assets) +
  "\n"
await writeFile("dist/sw.js", header + template)
