import { paths, renderGuide } from "./scripts/guides/render.mjs"
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwind from "@tailwindcss/vite"

const csp =
  "default-src 'self'; connect-src 'self' https://geocoding-api.open-meteo.com https://api.open-meteo.com; media-src 'self' blob:; base-uri 'none'; form-action 'none'; object-src 'none'; frame-src 'none'"
export default defineConfig({
  plugins: [
    {
      name: "dev-guides",
      configureServer(server) {
        server.middlewares.use((request, response, next) => {
          const path = request.url?.split("?")[0] ?? ""
          if (paths.includes(path + "/")) {
            response.writeHead(308, { Location: path + "/" }).end()
            return
          }
          const body = renderGuide(path, '<link rel="stylesheet" href="/src/style.css">')
          if (!body) return next()
          const type = path.endsWith(".xml") ? "application/xml" : "text/html"
          response.setHeader("Content-Type", type + "; charset=utf-8")
          response.end(body)
        })
      },
    },
    react(),
    tailwind(),
    {
      name: "production-security",
      apply: "build",
      transformIndexHtml() {
        return [
          {
            tag: "meta",
            attrs: { "http-equiv": "Content-Security-Policy", content: csp },
            injectTo: "head-prepend",
          },
        ]
      },
    },
  ],
  preview: {
    headers: {
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
      "Permissions-Policy": "camera=(self), microphone=(self), geolocation=(), serial=(self)",
    },
  },
})
