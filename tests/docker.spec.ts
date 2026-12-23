import { expect, test } from "@playwright/test"

test("container health, security headers, cache rules and private files", async ({ request }) => {
  test.skip(process.env.TEST_DOCKER !== "1", "Run against the Docker image")
  expect((await request.get("/health")).status()).toBe(200)
  const index = await request.get("/")
  expect(index.status()).toBe(200)
  expect(index.headers()).toMatchObject({
    "x-frame-options": "DENY",
    "x-content-type-options": "nosniff",
    "cache-control": "no-cache",
  })
  expect(index.headers()["permissions-policy"]).toContain("camera=(self)")
  expect(index.headers()["permissions-policy"]).toContain("microphone=(self)")
  const worker = await request.get("/sw.js")
  expect(worker.headers()["content-type"]).toContain("javascript")
  expect(worker.headers()["cache-control"]).toBe("no-cache")
  const entry = (await index.text()).match(/src="(\/assets\/[^"]+\.js)"/)?.[1]
  expect(entry).toBeTruthy()
  const script = await request.get(entry!)
  expect(script.status()).toBe(200)
  expect(script.headers()["cache-control"]).toContain("immutable")
  for (const path of ["/sws.toml", "/.env", "/assets/", "/src/main.tsx", "/tests/app.spec.ts"]) {
    expect((await request.get(path)).status()).toBe(404)
  }
})
