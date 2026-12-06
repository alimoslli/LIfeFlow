import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

const E2E_DB = process.env.E2E_DATABASE_URL ?? "postgresql://budgetflow:budgetflow_dev@localhost:5432/budgetflow_e2e";

/** A goal's milestone is celebrated once: leaving the page right away must not bring it back on the next visit. */
test("a goal milestone is celebrated once, even when you leave the page right away", async ({ page }) => {
  const email = await signUp(page, "Gia Goals");
  // a money goal just past halfway (Paris trip, $1,050 of $2,000)
  execFileSync("npx", ["tsx", "--conditions=react-server", "scripts/seed-coach.ts", email], { env: { ...process.env, DATABASE_URL: E2E_DB }, stdio: "pipe" });
  // it plays on load, before any tap: the phone must not try to vibrate then (browsers block it and log an error)
  const blocked: string[] = [];
  page.on("console", (m) => m.text().includes("vibrate") && blocked.push(m.text()));
  await page.goto("/goals");
  await expect(page.getByRole("status").filter({ hasText: "Paris trip: 53%" })).toBeVisible();
  expect(blocked).toEqual([]);
  // straight away to another page and back: not again
  await page.goto("/money");
  await page.goto("/goals");
  await expect(page.getByRole("heading", { name: "Goals" }).first()).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(page.getByRole("status").filter({ hasText: "Paris trip: 53%" })).toHaveCount(0);
});

/** Nothing lies over anything: the goal's star and its words never cross the hero's title or its "saved" line, and the words match the card. */
for (const size of [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
]) {
  test(`the goal banner stays off the hero's words and says the card's percent (${size.width})`, async ({ page }) => {
    await page.setViewportSize(size);
    const email = await signUp(page, "Gia Goals");
    execFileSync("npx", ["tsx", "--conditions=react-server", "scripts/seed-coach.ts", email], { env: { ...process.env, DATABASE_URL: E2E_DB }, stdio: "pipe" });
    await page.addInitScript(() => {
      const w = window as unknown as { __hits: number; __label: string };
      w.__hits = 0;
      document.addEventListener("lf:celebrate", (e) => (w.__label = (e as CustomEvent).detail.label));
      const hero = () => document.querySelector('section[aria-label="Closest goal"]');
      setInterval(() => {
        const layer = [...document.body.children].find((c) => (c as HTMLElement).style?.zIndex === "120");
        const h = hero();
        if (!layer || !h) return;
        const words = [...h.querySelectorAll("p")].map((p) => p.getBoundingClientRect());
        for (const part of layer.querySelectorAll("canvas, div div")) {
          const b = part.getBoundingClientRect();
          if (words.some((r) => b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top)) w.__hits++;
        }
      }, 40);
    });
    await page.goto("/goals");
    await expect(page.getByRole("status").filter({ hasText: "Paris trip" })).toBeVisible();
    await page.waitForTimeout(2300);
    const hits = await page.evaluate(() => (window as unknown as { __hits: number }).__hits);
    const label = await page.evaluate(() => (window as unknown as { __label: string }).__label);
    expect(hits).toBe(0);
    // $1,050 of $2,000, the same rounded percent the card's number comes from
    expect(label).toBe("Paris trip: 53%");
  });
}
