import { expect, test } from "@playwright/test";
import { pool, whatUsersSee } from "./helpers";

// Signed-out visitors land on the front page at "/", not the sign-in form.
test("a signed-out visitor sees the landing page and can get started", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1 }).first()).toHaveText("Connect your life to one sky, where your skyling sees what's coming.");
  await expect(page.locator("[data-app-loading]")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "See what it does" })).toHaveAttribute("href", "#moments");
  // Real logos for what it connects to.
  await expect(page.getByText("Connects to what you already use")).toBeVisible();
  // Questions open in place, and the Instagram link points at @lifeflowweb.
  await page.getByText("Is my data private?").click();
  await expect(page.getByText(/locked to your account/)).toBeVisible();
  await expect(page.getByRole("link", { name: /Instagram/ }).first()).toHaveAttribute("href", "https://www.instagram.com/lifeflowweb");
  await expect(page.getByRole("link", { name: "Get started" }).first()).toHaveAttribute("href", "/signup");
  await expect(page.getByRole("navigation", { name: "Account" }).getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");

  await page.getByRole("link", { name: "Get started" }).first().click();
  await page.waitForURL("**/signup");
  // Sign-up asks only for email and password; the name comes on the first screen after.
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByLabel("Your name")).toHaveCount(0);
});

test("the landing page never scrolls sideways", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("legal pages have a close button that goes back to where you were", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Footer" }).getByRole("link", { name: "Privacy" }).click();
  await expect(page.getByRole("heading", { name: "Privacy Policy" })).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("heading", { level: 1 }).first()).toHaveText("Connect your life to one sky, where your skyling sees what's coming.");

  await expect(page).toHaveURL(/\/$/);

  // The reworded intro: no "(we, us)" next to the operator's name.
  await page.goto("/terms");
  await expect(page.getByText(/agreement between you and Skylings by LifeFlow, which is run by/)).toBeVisible();
});

// The skyling has no fixed name: public copy says "your skyling", never "Jarvis", and never "assistant"
// (owner, 2026-11-09: "AI assistant" is overused and it's not what Skylings is).
test("the landing and legal pages never call the skyling Jarvis or an assistant", async ({ page }) => {
  for (const path of ["/", "/privacy", "/terms", "/integrity"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    expect(await whatUsersSee(page), path).not.toMatch(/jarvis/i);
    expect(await whatUsersSee(page), path).not.toMatch(/\bassistants?\b/i);
  }
  await page.goto("/");
  await expect(page.getByText(/skyling/i).first()).toBeVisible();
});

// The whole website is one page (owner, 2026-11-21: "I want it all on one page"; docs/backlog/2026-11-21-one-page-website.md).
test("about us is on the front page, and old About links land on it", async ({ page }) => {
  await page.goto("/");
  const about = page.getByRole("region", { name: "We built the app we needed." });
  await expect(about.getByRole("list", { name: "The people behind it" }).getByRole("listitem")).toHaveCount(2);
  await expect(about.getByRole("img", { name: "Ali Moslli, CEO & Developer" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Footer" }).getByRole("link", { name: "About us" })).toHaveAttribute("href", "#about");
  await page.goto("/about");
  await page.waitForURL((u) => u.pathname === "/" && u.hash === "#about");
  await expect(about.getByRole("heading", { level: 2 })).toBeInViewport();
});

test("while the waitlist is on, the page says how the line works and every button joins it", async ({ page }) => {
  await pool.query("update app_access set waitlist_on = true");
  try {
    await page.goto("/");
    const line = page.getByRole("region", { name: "How the waitlist works." });
    await expect(line.getByRole("listitem")).toHaveCount(3);
    await expect(line).toContainText("up to 10 a day");
    await expect(page.getByRole("link", { name: "Get started" })).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Account" }).getByRole("link", { name: "Join the waitlist" })).toHaveAttribute("href", "/signup");
    await page.screenshot({ path: "test-results/landing-waitlist.png", fullPage: true });
    // a phone's width: the same page, nothing sideways
    await page.setViewportSize({ width: 393, height: 852 });
    await page.goto("/");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: "test-results/landing-waitlist-phone.png", fullPage: true });
    // the header keeps "Sign in" on one line beside the longer button, down to a small phone
    const signIn = page.getByRole("navigation", { name: "Account" }).getByRole("link", { name: "Sign in" });
    for (const width of [393, 360]) {
      await page.setViewportSize({ width, height: 800 });
      expect((await signIn.boundingBox())!.height, `${width}px`).toBeLessThanOrEqual(48);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${width}px`).toBeLessThanOrEqual(0);
    }
  } finally {
    await pool.query("update app_access set waitlist_on = false");
  }
  await page.goto("/");
  await expect(page.getByRole("region", { name: "How the waitlist works." })).toHaveCount(0);
});

// owner, 2026-12-07: the app is "Skylings"; "LifeFlow" is the company and reads only as "Skylings by LifeFlow".
test("public pages say Skylings, and LifeFlow only as the company line", async ({ page }) => {
  for (const path of ["/", "/privacy", "/terms", "/integrity", "/support", "/login", "/signup", "/forgot-password"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    const seen = await whatUsersSee(page);
    expect(seen.replace(/Skylings by LifeFlow/g, ""), path).not.toMatch(/LifeFlow/);
    expect(seen, path).not.toMatch(/\b([Tt]he|[Aa]n?) Skylings\b/);
  }
  await page.goto("/");
  await expect(page).toHaveTitle(/^Skylings/);
  const manifest = await (await page.request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ name: "Skylings", short_name: "Skylings" });
});

test("the front page carries structured data and sign-in pages are noindex", async ({ page }) => {
  await page.goto("/");
  const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent()) ?? "{}");
  const types = ld["@graph"].map((n: { "@type": string }) => n["@type"]);
  expect(types).toEqual(["Organization", "MobileApplication", "FAQPage"]);
  for (const path of ["/login", "/signup"]) {
    await page.goto(path);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  }
});
