import { expect, test, type Page } from "@playwright/test"
import en from "../app/i18n/dictionaries/en"

async function expectSectionInViewport(page: Page, selector: string) {
  await expect
    .poll(() =>
      page.locator(selector).evaluate((element) => {
        const rect = element.getBoundingClientRect()
        return rect.top < window.innerHeight && rect.bottom > 0
      })
    )
    .toBe(true)
}

test("renders the home page and primary actions", async ({ page }) => {
  await page.goto("/")

  await expect(page.getByRole("main")).toBeAttached()
  for (const heading of [
    en.about.statement,
    en.timeline.title,
    en.tools.title,
    en.interests.title,
    en.flightRadar.title,
  ]) {
    await expect(page.getByRole("heading", { name: heading })).toBeAttached()
  }

  await expect(page.getByRole("link", { name: en.footer.contact })).toHaveAttribute(
    "href",
    "/contact"
  )
  await expect(page.getByRole("link", { name: en.hero.secondaryActionLabel })).toHaveAttribute(
    "href",
    "/cv?lang=en"
  )
  await expect(page.getByRole("link", { name: en.hero.secondaryActionLabel })).toHaveAttribute(
    "target",
    "_blank"
  )
  await expect(page.getByRole("link", { name: en.hero.secondaryActionLabel })).toHaveAttribute(
    "rel",
    /noopener/
  )
  const heroSocials = page.getByRole("navigation", { name: en.hero.socialsLabel })
  await expect(heroSocials.getByRole("link", { name: /LinkedIn/ })).toHaveAttribute(
    "href",
    "https://example.com/linkedin"
  )
  await expect(heroSocials.getByRole("link", { name: /GitHub/ })).toHaveAttribute(
    "href",
    "https://example.com/github"
  )
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://www.jhass.dev"
  )
})

test("sends Japanese URLs to English while Japanese is switched off", async ({ page }) => {
  await page.goto("/ja/contact")

  await expect(page).toHaveURL(/\/contact$/)
  await expect(page.locator("html")).toHaveAttribute("lang", "en")
  await expect(page.getByLabel(en.nav.languageLabel)).toHaveCount(0)
  await expect(page.locator('link[hreflang="ja"]')).toHaveCount(0)
})

test("renders the contact directory from environment links", async ({ page }) => {
  await page.goto("/contact")

  await expect(
    page.getByRole("heading", { name: `${en.contact.titleLead} ${en.contact.titleAccent}` })
  ).toBeVisible()
  await expect(page.getByRole("link", { name: "e2e@example.com" })).toHaveAttribute(
    "href",
    "mailto:e2e@example.com"
  )
  await expect(page.getByRole("link", { name: /LinkedIn/ })).toHaveAttribute(
    "href",
    "https://example.com/linkedin"
  )
  await expect(page.getByRole("link", { name: /GitHub/ })).toHaveAttribute(
    "href",
    "https://example.com/github"
  )
  await expect(page.getByRole("link", { name: /Instagram/ })).toHaveAttribute(
    "href",
    "https://example.com/instagram"
  )
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://www.jhass.dev/contact"
  )
})

test("smoothly navigates to home page sections", async ({ page }) => {
  await page.goto("/")
  const desktopNavigation = page.getByRole("navigation", { name: "Primary" })

  await desktopNavigation.getByRole("link", { name: en.nav.about }).click()
  await expectSectionInViewport(page, "#about-me")

  await desktopNavigation.getByRole("link", { name: en.nav.work }).click()
  await expectSectionInViewport(page, "#experience")
})

test("collapses and reopens the full-name navigation mark", async ({ page }) => {
  await page.goto("/")
  const navigation = page.getByRole("navigation", { name: "Primary" })
  const fullName = navigation.getByText(en.nav.identity, { exact: true })
  const monogram = navigation.getByText(en.nav.monogram, { exact: true })

  await expect(navigation).toHaveAttribute("data-scrolled", "false")
  await expect(fullName).toHaveCSS("opacity", "1")
  await expect(monogram).toHaveCSS("opacity", "0")

  await page.locator("#about-me").scrollIntoViewIfNeeded()
  await page.mouse.move(0, 100)
  await expect(navigation).toHaveAttribute("data-scrolled", "true")
  await expect(monogram).toHaveCSS("opacity", "1")

  await navigation.hover()
  await expect(fullName).toHaveCSS("opacity", "1")
  await expect(monogram).toHaveCSS("opacity", "0")
})

test("presents the profile as an editorial spread", async ({ page }) => {
  await page.goto("/#about-me")
  const profile = page.locator("#about-me")

  await expect(
    profile.getByRole("complementary", {
      name: en.about.annotationsLabel,
    })
  ).toBeVisible()
  await expect(profile.getByTestId("about-lead-story")).toHaveCSS(
    "grid-column-start",
    "1"
  )
  await expect(profile.getByTestId("about-annotations")).toHaveCSS("position", "sticky")
  await expect(profile.getByTestId("about-facts").locator("> div")).toHaveCount(en.about.profileFacts.length)

  const hasHorizontalOverflow = await profile.evaluate(
    (element) => element.scrollWidth > element.clientWidth
  )
  expect(hasHorizontalOverflow).toBe(false)
})

test("keeps timeline geometry aligned and disclosure content clipped", async ({ page }) => {
  await page.goto("/#experience")
  const stop = page.locator("[data-timeline-stop]").first()
  const marker = stop.locator("[data-timeline-marker]")

  const alignmentDelta = await stop.evaluate((element, markerElement) => {
    const stopRect = element.getBoundingClientRect()
    const markerRect = (markerElement as HTMLElement).getBoundingClientRect()
    const rail = getComputedStyle(element, "::before")
    const railCenter =
      stopRect.left + Number.parseFloat(rail.left) + Number.parseFloat(rail.width) / 2
    return Math.abs(railCenter - (markerRect.left + markerRect.width / 2))
  }, await marker.elementHandle())
  expect(alignmentDelta).toBeLessThan(1)

  const toggle = page.getByRole("button", { name: en.timeline.readMore }).first()
  const panelId = await toggle.getAttribute("aria-controls")
  const firstTask = page.locator(`[id="${panelId}"] li`).first()
  await expect(firstTask).toBeHidden()
  await toggle.click()
  await expect(firstTask).toBeVisible()
})

test("renders the tools card deck", async ({ page }) => {
  await page.goto("/#tools")
  const collection = page.getByRole("list", {
    name: en.tools.collectionLabel,
  })

  const tools = en.tools.items
  await expect(collection.getByRole("listitem")).toHaveCount(tools.length)
  for (const tool of tools) {
    await expect(collection.locator(`[data-tool="${tool.name}"]`)).toContainText(
      tool.category
    )
  }
  const legendaryCount = tools.filter((tool) => tool.rarity === "Legendary").length
  await expect(
    page.getByRole("list", { name: en.tools.rarityGuideLabel }).locator('[data-rarity="legendary"]')
  ).toContainText(String(legendaryCount).padStart(2, "0"))
})

test("prepares nearby tool cards and releases their layers after the flip", async ({ page }) => {
  await page.goto("/")
  const slot = page.getByRole("list", { name: en.tools.collectionLabel }).getByRole("listitem").first()
  const header = slot.locator("header")
  const approach = () =>
    slot.evaluate((element) => {
      const top = window.scrollY + element.getBoundingClientRect().top
      window.scrollTo({ top: top - window.innerHeight - 200, behavior: "instant" })
    })

  await approach()
  await expect(header).toHaveCSS("will-change", "transform")
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }))
  await expect(header).toHaveCSS("will-change", "auto")

  await approach()
  await expect(header).toHaveCSS("will-change", "transform")
  await slot.evaluate((element) => element.scrollIntoView({ behavior: "instant", block: "center" }))
  await expect(header).toHaveCSS("will-change", "auto")
  await expect(slot.locator("dl > div").last()).toHaveCSS("opacity", "1")
})

test("reveals every stat after jumping directly to the tool cards", async ({ page }) => {
  await page.goto("/#tools")
  const deck = page.getByRole("list", { name: en.tools.collectionLabel })
  const card = deck.getByRole("listitem").first()
  await card.evaluate((slot) => slot.scrollIntoView({ behavior: "instant", block: "center" }))
  const stats = card.locator("dl > div")
  await expect(stats).toHaveCount(3)
  for (const stat of await stats.all()) {
    await expect(stat).toHaveCSS("opacity", "1")
    await expect(stat).toHaveCSS("transform", "none")
  }
})

test("releases the Interests photo layers before the reveal", async ({ page }) => {
  await page.goto("/")
  const photo = page.locator('#interests [data-active="true"] img').first().locator("..")
  const scrollNear = (distance: number) =>
    photo.evaluate((element, gap) => {
      const top = window.scrollY + element.getBoundingClientRect().top
      window.scrollTo({ top: top - window.innerHeight - gap, behavior: "instant" })
    }, distance)

  await scrollNear(480)
  await expect(photo).toHaveCSS("will-change", "transform")
  await scrollNear(1100)
  await expect(photo).toHaveCSS("will-change", "auto")
  await scrollNear(480)
  await expect(photo).toHaveCSS("will-change", "transform")
  await scrollNear(100)
  await expect(photo).toHaveCSS("will-change", "auto")
  await expect(photo).not.toBeInViewport()
  await photo.scrollIntoViewIfNeeded()
  await expect(photo).toHaveCSS("will-change", "auto")
})

test("releases the boarding pass layers before the pass becomes visible", async ({ page }) => {
  await page.goto("/")
  const pass = page.locator('[aria-labelledby="travel-log-heading"] a').locator("..")
  await expect(pass).toHaveCSS("will-change", "opacity")
  const preparedWhileVisible = await pass.evaluate(async (element) => {
    element.scrollIntoView({ block: "center", behavior: "instant" })
    for (;;) {
      await new Promise(requestAnimationFrame)
      const style = getComputedStyle(element)
      if (Number(style.opacity) > 0) return style.willChange
    }
  })
  expect(preparedWhileVisible).toBe("auto")
  await expect(pass).toHaveCSS("opacity", "1")
})

test("renders imprint contact links", async ({ page }) => {
  await page.goto("/imprint")

  await expect(
    page.getByRole("heading", { name: en.imprint.title })
  ).toBeVisible()
  await expect(page.getByRole("link", { name: "e2e@example.com" })).toHaveAttribute(
    "href",
    "mailto:e2e@example.com"
  )
  await expect(page.getByRole("link", { name: "+49 123 456789" })).toHaveAttribute(
    "href",
    "tel:+49123456789"
  )
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://www.jhass.dev/imprint"
  )
})

test("opens the CV redirect in a new tab", async ({ context, page }) => {
  await context.route("**/cv?lang=en", async (route) => {
    await route.fulfill({
      status: 302,
      headers: { location: "/e2e-cv.pdf" },
    })
  })
  await context.route("**/e2e-cv.pdf", async (route) => {
    await route.fulfill({
      contentType: "application/pdf",
      body: "%PDF-1.4\n%%EOF",
    })
  })

  await page.goto("/")
  const newTabPromise = context.waitForEvent("page")
  await page.getByRole("link", { name: en.hero.secondaryActionLabel }).click()
  const newTab = await newTabPromise

  await newTab.waitForURL("**/e2e-cv.pdf")
  expect(newTab.url()).toContain("/e2e-cv.pdf")
})

test("serves files that sit outside the localized pages", async ({ request }) => {
  const response = await request.get("/.well-known/discord")

  expect(response.status()).toBe(200)
})

test("redirects locale prefixes on routes that aren't localized", async ({ request }) => {
  for (const path of ["/cv", "/blog/rss.xml", "/sitemap.xml"]) {
    const response = await request.get(`/en${path}`, { maxRedirects: 0 })

    expect(response.status()).toBe(308)
    expect(response.headers().location).toBe(path)
  }
})

test("includes the 404 page in the server's HTML", async ({ request }) => {
  for (const path of ["/missing-page", "/missing-file.png", "/blog/missing-post"]) {
    const response = await request.get(path)

    expect(response.status()).toBe(404)
    expect(await response.text()).toContain(`<h1>${en.notFound.title}</h1>`)
  }
})

test("shows the site's 404 page for a missing file", async ({ page }) => {
  const response = await page.goto("/missing-file.png")

  expect(response?.status()).toBe(404)
  await expect(page.getByRole("heading", { name: en.notFound.title })).toBeVisible()
  await expect(page.getByRole("navigation").first()).toBeVisible()
})

test("tracks the reading position after leaving and returning to the timeline", async ({ page }) => {
  await page.goto("/")
  const stops = page.locator("[data-timeline-stop]")
  const second = stops.nth(1)
  const marker = second.locator("[data-timeline-marker]")
  await expect(marker).toHaveCSS("will-change", "transform")
  await second.evaluate((stop) => stop.scrollIntoView({ behavior: "instant" }))
  await expect(second).toHaveAttribute("data-active", "true")
  await expect(marker).toHaveCSS("will-change", "auto")
  await expect(stops.first()).toHaveAttribute("data-reached", "true")

  await page.locator("#tools").evaluate((section) => section.scrollIntoView({ behavior: "instant" }))
  await expect(second).toHaveAttribute("data-active", "false")
  await stops.first().evaluate((stop) => stop.scrollIntoView({ behavior: "instant" }))
  await expect(stops.first()).toHaveAttribute("data-active", "true")
  await expect(second).toHaveAttribute("data-reached", "false")
})

test.describe("static tool cards", () => {
  test.use({ javaScriptEnabled: false })

  test("shows the card faces and stats without JavaScript", async ({ page }) => {
    await page.goto("/#tools")
    const deck = page.getByRole("list", { name: en.tools.collectionLabel })
    const slots = deck.getByRole("listitem")
    await expect(slots).toHaveCount(en.tools.items.length)
    for (const slot of await slots.all()) {
      await expect(slot).toHaveCSS("opacity", "1")
      await expect(slot.locator("[data-tool]")).toHaveCSS("visibility", "visible")
      await expect(slot.locator("dl > div").first()).toHaveCSS("opacity", "1")
    }
  })
})

test("pauses offscreen steam and preserves its animation clock on return", async ({ page }) => {
  await page.goto("/")
  const coffee = page.locator('[data-icon="coffee"]')
  const steam = () => coffee.evaluate((icon) =>
    icon.getAnimations({ subtree: true }).map(({ playState, startTime }) => ({ playState, startTime }))
  )
  const states = async () => (await steam()).map(({ playState }) => playState)
  await expect.poll(states).toEqual(["paused", "paused", "paused"])
  const showCoffee = () => coffee.evaluate((icon) =>
    icon.scrollIntoView({ block: "center", behavior: "instant" })
  )
  await showCoffee()
  await expect.poll(states).toEqual(["running", "running", "running"])
  const original = await steam()
  await page.locator("#tools").evaluate((tools) => tools.scrollIntoView({ behavior: "instant" }))
  await expect.poll(states).toEqual(["paused", "paused", "paused"])
  await showCoffee()
  await expect.poll(steam).toEqual(original)
})

test("only transitions stats and flight routes when they enter view", async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener("transitionrun", (event) => {
      if (!(event.target instanceof Element)) return
      if (event.target.matches("[data-motion-metric]") && event.propertyName === "opacity") {
        document.documentElement.dataset.metricTransition = "true"
      }
      if (event.target.matches("path") && event.propertyName === "stroke-dashoffset") {
        document.documentElement.dataset.routeTransition = "true"
      }
    })
  })
  await page.goto("/")
  const root = page.locator("html")
  await expect(root).toHaveAttribute("data-motion-ready", "true")
  await expect(page.locator('[data-icon="coffee"]')).toBeAttached()
  await page.evaluate(() => new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  ))
  await expect(root).not.toHaveAttribute("data-metric-transition", "true")
  await expect(root).not.toHaveAttribute("data-route-transition", "true")
  await page.locator("[data-motion-metric]").first().scrollIntoViewIfNeeded()
  await expect(root).toHaveAttribute("data-metric-transition", "true")
  await page.locator('section[aria-labelledby="travel-log-heading"] svg[role="img"]').scrollIntoViewIfNeeded()
  await expect(root).toHaveAttribute("data-route-transition", "true")
})
