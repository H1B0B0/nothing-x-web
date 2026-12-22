import { test, expect } from "@playwright/test"
import { catalogue } from "../src/device/models"

const site = "https://nothing-x.com"

test("sitemap covers every device and platform in both languages with reciprocal metadata", async ({
  request,
}) => {
  const sitemap = await request.get("/sitemap.xml")
  expect(sitemap.headers()["content-type"]).toContain("xml")
  const urls = Array.from((await sitemap.text()).matchAll(/<loc>(.*?)<\/loc>/g), (m) => m[1])
  const pages = urls.filter((url) => url !== site + "/")
  expect(pages).toHaveLength(2 * (catalogue.length + 4 + 1))
  const descriptions = new Set<string>()
  const titles = new Set<string>()
  for (const url of pages) {
    const { pathname } = new URL(url)
    const result = await request.get(pathname)
    expect(result.status(), url).toBe(200)
    const html = await result.text()
    expect(html).toContain(`rel="canonical" href="${url}"`)
    const base = pathname.replace(/^\/fr\//, "/")
    for (const lang of ["fr", "en", "x-default"]) {
      const href = site + (lang === "fr" ? "/fr" : "") + base
      expect(html).toContain(`hreflang="${lang}" href="${href}"`)
      expect(pages).toContain(href)
    }
    const graph = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1])[
      "@graph"
    ]
    expect(graph[0].url).toBe(url)
    expect(graph[1]["@type"]).toBe("BreadcrumbList")
    expect(html).toContain(`property="og:url" content="${url}"`)
    expect(html).toContain(`name="description" content="${graph[0].description}"`)
    titles.add(graph[0].name)
    descriptions.add(graph[0].description)
  }
  expect(titles.size).toBe(pages.length)
  expect(descriptions.size).toBe(pages.length)
  expect(await (await request.get("/sw.js")).text()).not.toContain("/fr/devices/")
})

test("browse static guides without scripts, switch languages and find the selected profile", async ({
  browser,
}) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 780 } })
  await page.goto("/fr/mac/")
  await expect(page.getByRole("link", { name: /Ouvrir les réglages/ })).toHaveAttribute(
    "href",
    "/#settings",
  )
  await page.getByRole("link", { name: /Nothing Ear \(3\) B173/ }).click()
  await expect(page.locator("h1")).toHaveText("Nothing Ear (3)")
  await page.getByRole("link", { name: "English" }).click()
  await expect(page).toHaveURL("/devices/nothing-ear-3/")
  await expect(page.getByRole("link", { name: "Connect Nothing Ear (3)" })).toHaveAttribute(
    "href",
    "/#model=B173",
  )
  await expect(page.getByText("How do I use the TALK button on a call?")).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await page.goto("/devices/cmf-buds-pro-2/")
  for (const code of ["B172", "B195"])
    await expect(page.locator(`a[href="/#model=${code}"]`)).toHaveCount(1)
  await page.close()
})
