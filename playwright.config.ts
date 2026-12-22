import { defineConfig } from "@playwright/test"
import { existsSync } from "node:fs"
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --port 4210 --strictPort --bypass-lock",
    url: "http://127.0.0.1:4210",
  },
  use: {
    baseURL: "http://127.0.0.1:4210",
    launchOptions: {
      executablePath:
        process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
    },
  },
})
