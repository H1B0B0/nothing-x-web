import { defineConfig } from "@playwright/test"
import { existsSync } from "node:fs"

const baseURL = "http://127.0.0.1:4210"

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  webServer:
    process.env.TEST_DOCKER === "1"
      ? undefined
      : {
          command: "npm run preview -- --host 127.0.0.1 --port 4210 --strictPort --bypass-lock",
          url: baseURL,
        },
  use: {
    baseURL,
    launchOptions: {
      executablePath:
        process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
    },
  },
})
