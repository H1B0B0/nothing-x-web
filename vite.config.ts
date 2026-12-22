import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwind from "@tailwindcss/vite"

const csp =
  "default-src 'self'; connect-src 'self' http://127.0.0.1:39173; base-uri 'none'; form-action 'none'; object-src 'none'; frame-src 'none'"
export default defineConfig({
  plugins: [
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
      "Permissions-Policy": "camera=(), microphone=(self), geolocation=(), serial=(self)",
    },
  },
})
