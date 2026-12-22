import { mkdir, readFile, writeFile } from "node:fs/promises"
import { paths, renderGuide } from "./render.mjs"

// Share the app's single hashed Tailwind stylesheet, including its local font.
const home = await readFile("dist/index.html", "utf8")
const style = home.match(/<link rel="stylesheet"[^>]+>/)?.[0]
if (!style) throw Error("No built stylesheet for the guide pages")
if (new Set(paths).size !== paths.length) throw Error("Duplicate guide route")
for (const path of paths) {
  await mkdir("dist" + path, { recursive: true })
  await writeFile("dist" + path + "index.html", renderGuide(path, style))
}
await writeFile("dist/sitemap.xml", renderGuide("/sitemap.xml", style))
console.log(`Generated ${paths.length} guides and sitemap.xml`)
