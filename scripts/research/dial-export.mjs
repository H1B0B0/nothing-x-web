// Build an optional, offline watch editor with no device discovery or server.
import { build } from "vite"
import react from "@vitejs/plugin-react"
import { readFileSync, readdirSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
const output = process.argv[2]
const activity = process.argv.includes("--activity")
if (!output) throw Error("Pass an output HTML path after running npm run build.")
const entry = resolve("dial-preview.jsx")
const result = await build({
  configFile: false,
  publicDir: false,
  plugins: [
    react(),
    {
      name: "dial-preview",
      resolveId(id) {
        if (id === entry) return entry
      },
      load(id) {
        if (id === entry)
          return `
      import {createRoot} from "react-dom/client"
      import Editor from "./src/ui/${activity ? "Activity" : "DialEditor"}.tsx"
      createRoot(document.getElementById("editor")).render(<Editor />)
    `
      },
    },
  ],
  build: { write: false, rolldownOptions: { input: entry, output: { format: "iife" } } },
})
const js = result.output.find((chunk) => chunk.type === "chunk").code
const dir = "dist/assets/"
const style = readFileSync(dir + readdirSync(dir).find((f) => f.endsWith(".css")), "utf8").replace(
  /\/assets\/[\w.-]+\.woff2/g,
  (f) => "data:font/woff2;base64," + readFileSync("dist" + f).toString("base64"),
)
const notices = ["react", "react-dom", "scheduler", "lucide-react", "@fontsource-variable/geist"]
  .map((name) => name + "\n" + readFileSync("node_modules/" + name + "/LICENSE", "utf8"))
  .join("\n\n")
const license = readFileSync("LICENSE", "utf8")
writeFileSync(
  output,
  `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src blob: data:; base-uri 'none'; form-action 'none'">
<title>${activity ? "Activité" : "Cadrans"} CMF · Nothing X Web</title><style>${style}
main{width:min(100%,460px);margin:auto;padding:22px 14px}header{display:flex;align-items:center;justify-content:space-between;font:12px monospace;letter-spacing:1px;color:#ccc;margin:0 6px 20px}
header i{background:#f6352a;border-radius:100%;width:9px;height:9px;display:inline-block}footer{margin:20px;color:#aaaab1;font-size:12px}pre{white-space:pre-wrap;overflow-wrap:anywhere}
</style></head>
<body><main><header><span><i></i> NOTHING X WEB</span><span>CMF / HORS LIGNE</span></header>
<section class="card"><h1 class="title">${activity ? "Activité · Fichiers locaux" : "Créer un cadran photo"}</h1>
<div id="editor">Ouvre ce fichier dans un navigateur avec JavaScript activé.</div></section>
<footer>${activity ? "Fermer le fichier efface le bilan." : "Éditeur indépendant."} Aucune connexion requise.
<details><summary>Licences et sources</summary><p>Nothing X Web · AGPL-3.0 · Voir les <a href="https://github.com/H1B0B0/nothing-x-web" rel="noreferrer">sources sur GitHub</a>, scripts/research/dial-export.mjs et src/ui/${activity ? "Activity" : "DialEditor"}.tsx.</p><pre>${(license + "\n" + notices).replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</pre></details></footer></main>
<script>${js.replaceAll("</script", "<\\/script")}</script></body></html>`,
)
