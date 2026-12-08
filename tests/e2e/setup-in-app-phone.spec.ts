import { mkdirSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { pool, queryAsUser, shown, signUp, fillBirthday } from "./helpers";

// Setup in the app (owner, 2026-11-12): the new account lands on the real Today and the skyling walks them through it.
test.use({
  viewport: { width: 393, height: 852 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  // a fake microphone only: no real voice or model call is made (the voice service address is blocked below)
  permissions: ["microphone"],
  launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] },
});

const SHOTS = process.env.SETUP_SHOTS; // set to a folder to write the pictures for the owner
async function shot(page: Page, name: string, dir = SHOTS) {
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  await page.waitForTimeout(3300); // the motion settles, and the skyling has finished saying its note
  await page.screenshot({ path: `${dir}/${name}.png` });
}

const FEED = "https://canvas-e2e.example.edu/feeds/calendars/user_E2eFakeFeedLink0123456789.ics";
const note = (page: Page) => page.getByTestId("setup-note");

/** A made-up class schedule, drawn as a picture and uploaded like a screenshot (nothing real). */
async function schedulePicture(page: Page) {
  const p = await page.context().newPage();
  await p.setViewportSize({ width: 390, height: 420 });
  await p.setContent(`<body style="font:16px sans-serif;margin:0;padding:18px;background:#fff">
    <h2 style="margin:0 0 10px">Fall schedule (made up)</h2>
    <table style="width:100%;border-collapse:collapse" border="1" cellpadding="8">
      <tr><td>BIO 110</td><td>Mon Wed Fri</td><td>10:00 to 10:50</td><td>Room 210</td></tr>
      <tr><td>ENG 101</td><td>Tue Thu</td><td>1:00 to 2:15</td><td></td></tr></table></body>`);
  const buffer = await p.screenshot({ type: "png" });
  await p.close();
  return { name: "schedule.png", mimeType: "image/png", buffer };
}

/** Sign-up, then the setup inside the app: the first steps up to "pick the first connection". */
async function toConnect(page: Page, opts: { shots?: boolean } = {}) {
  const email = await signUp(page, "Maya Chen", { onboarding: "stay", ai: false });
  await page.goto("/");
  await page.waitForURL((u) => u.pathname === "/");
  // the real Today: the same sky and the same chat bar, with the skyling's note where its note always sits
  await expect(page.getByTestId("day-clock")).toBeVisible();
  await expect(page.locator(".dc-today[data-setup=meet]")).toBeVisible();
  await expect(page.getByRole("link", { name: "Money" })).toHaveCount(0); // the app's tabs wait until setup is done
  await expect(page.locator(".dc-dock").getByRole("textbox", { name: "Message Ray" })).toBeVisible();
  await expect(note(page).getByRole("button", { name: "Meet the skylings" })).toBeVisible();
  if (opts.shots) await shot(page, "01-meet-the-skylings-note");
  await note(page).getByRole("button", { name: "Meet the skylings" }).click();
  const meet = page.getByRole("dialog", { name: "Meet the skylings" });
  await meet.getByRole("radio", { name: /^Ray/ }).click();
  await meet.getByLabel("Skyling's name").fill("Nova");
  expect(Math.round((await meet.getByLabel("Skyling's name").boundingBox())!.height)).toBeGreaterThanOrEqual(44);
  if (opts.shots) await shot(page, "02-meet-the-skylings-sheet");
  await meet.getByRole("button", { name: "This one" }).click();

  await expect(note(page).getByText("I'm Nova.", { exact: false })).toBeVisible();
  if (opts.shots) await shot(page, "03-about-you-note");
  await note(page).getByRole("button", { name: "About you" }).click();
  const about = page.getByRole("dialog", { name: "About you" });
  await about.getByLabel("What should I call you?").fill("Maya");
  await about.getByRole("radio", { name: /^Both/ }).click();
  await fillBirthday(about, "2005-04-12");
  if (opts.shots) await shot(page, "04-about-you-sheet");
  await about.getByRole("button", { name: "Continue" }).click();
  await expect(note(page).getByText("Hi Maya.", { exact: false })).toBeVisible();
  await expect(page.locator(".dc-today[data-setup=connect]")).toBeVisible();
  return email;
}

test("a new account sets up on Today, connects Canvas for real, sees the week land, learns the sky and finishes", async ({ page }) => {
  const email = await toConnect(page, { shots: true });
  await shot(page, "05-first-connection-note");
  // nothing is skippable: there's no skip and no way to the rest of the app yet
  await expect(page.getByRole("button", { name: /skip/i })).toHaveCount(0);
  await page.goto("/plan");
  await page.waitForURL((u) => u.pathname === "/");
  await expect(page.locator(".dc-today[data-setup=connect]")).toBeVisible();
  const [before] = await queryAsUser<{ o: string }>(email, "select preferences->>'onboarding' as o from users where email = $1", [email]);
  expect(before.o).toBe("pending");

  await note(page).getByRole("button", { name: "Pick the first one" }).click();
  const sheet = page.getByRole("dialog", { name: "Your first connection" });
  // a student: the picture first (anyone can), Canvas next, then Google, Outlook and the bank last
  await expect(sheet.locator("[data-way]").first()).toHaveAttribute("data-way", "photo");
  await expect(sheet.locator("[data-way]").nth(1)).toHaveAttribute("data-way", "canvas");
  await expect(sheet.locator("[data-way]").last()).toHaveAttribute("data-way", "bank");
  await shot(page, "06-first-connection-sheet");
  await sheet.getByText("Nothing here works for me").click();
  await expect(sheet.getByTestId("no-connection")).toBeVisible();
  await expect(sheet.getByRole("button", { name: /skip|continue|finish/i })).toHaveCount(0);
  await shot(page, "07-nothing-works-message-or-voice");
  await sheet.getByRole("button", { name: "All the ways" }).click();

  await sheet.getByRole("button", { name: "Connect Canvas" }).click();
  await expect(sheet.getByText("Tap Calendar Feed (bottom right) and copy the link.")).toBeVisible();
  await sheet.getByLabel("Calendar Feed link").fill(FEED);
  await shot(page, "08-canvas-link");
  await sheet.getByRole("button", { name: "Connect Canvas" }).click();

  // landed: Canvas is connected for real and the week is on the wheel, opened
  await expect(page.locator(".dc-today[data-setup=landed]")).toBeVisible({ timeout: 30_000 });
  // the proof: the skyling reads the week, then says one real thing from the saved records, with its day and time
  await expect(note(page).getByText("Looking at your week.", { exact: false })).toBeVisible();
  await expect(note(page).getByTestId("setup-step")).toHaveText("What I noticed");
  await expect(note(page).getByTestId("setup-words")).toContainText(/\d{1,2}:\d{2} (AM|PM)/);
  await expect(page.getByTestId("day-clock")).toHaveAttribute("data-state", "timeline");
  await expect(page.getByRole("button", { name: /^Lab report 2/ }).first()).toBeAttached();
  await shot(page, "09-the-week-lands-on-the-wheel");
  const [canvas] = await queryAsUser<{ status: string }>(email, "select status from integrations where provider = 'canvas'");
  expect(canvas.status).toBe("connected");

  // learn: fold, turn, open and fold it again on their own sky, then finish
  // the proof's button turns the sky to the stop, then the skyling is curious: three questions, each skippable
  await note(page).getByRole("button", { name: "Show me", exact: true }).click();
  await expect(note(page).getByText("Now I'm curious about you.", { exact: false })).toBeVisible();
  await shot(page, "09b-curious");
  await note(page).getByRole("button", { name: "Sure, ask me" }).click();
  await expect(note(page).getByTestId("setup-step")).toHaveText("1 of 3");
  await expect(note(page).getByText("What's your story?")).toBeVisible();
  await shot(page, "09c-your-story");
  await note(page).getByLabel("What's your story?").fill("Second year, bio major, working toward vet school");
  await note(page).getByRole("button", { name: "Save" }).click();
  await expect(note(page).getByTestId("setup-step")).toHaveText("2 of 3");
  await expect(note(page).getByText("What usually goes wrong in your week?")).toBeVisible();
  await shot(page, "09d-what-goes-wrong");
  await note(page).getByRole("button", { name: "Late nights" }).click(); // a tap answer saves at once
  await expect(note(page).getByTestId("setup-step")).toHaveText("3 of 3");
  await note(page).getByRole("button", { name: "Skip" }).click(); // the third is skipped: nothing saved for it
  const known = await queryAsUser<{ source: string }>(email, "select source from memories order by created_at");
  expect(known.map((k) => k.source)).toEqual(["user", "user"]);
  await shown(page, "Show me how to read it").click();
  await expect(page.getByTestId("day-clock")).toHaveAttribute("data-state", "clock");
  await shot(page, "10-read-your-sky");
  await page.getByRole("button", { name: /^Today\. Now / }).click();
  await expect(page.getByTestId("day-clock")).toHaveAttribute("data-state", "timeline");
  await expect(note(page).getByText("Open it (done)")).toBeAttached();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("day-clock")).toHaveAttribute("data-state", "clock");
  await expect(note(page).getByText("Fold it back (done)")).toBeAttached();
  await shot(page, "11-read-your-sky-done");
  await page.getByRole("button", { name: "Go to my sky" }).click();
  await expect(page.locator(".dc-today[data-setup]")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Maya");
  await expect(page.getByRole("link", { name: "Money" }).first()).toBeVisible();
  const [after] = await queryAsUser<{ o: string; b: string }>(
    email,
    "select preferences->>'onboarding' as o, preferences->>'birthDate' as b from users where email = $1",
    [email],
  );
  expect(after).toEqual({ o: "done", b: "2005-04-12" });
  await shot(page, "12-their-own-today");
});

test("a picture of a class schedule: read, checked with one tap, and it lands on the wheel", async ({ page }) => {
  const email = await toConnect(page);
  await note(page).getByRole("button", { name: "Pick the first one" }).click();
  const sheet = page.getByRole("dialog", { name: "Your first connection" });
  await sheet.getByRole("button", { name: "Add a picture of your schedule" }).click();
  await expect(sheet.getByText("sends the picture to OpenAI", { exact: false })).toBeVisible();
  await shot(page, "p1-picture-sheet");
  await sheet.getByTestId("schedule-file").setInputFiles(await schedulePicture(page));
  await expect(sheet.getByRole("checkbox", { name: /BIO 110/ })).toBeVisible({ timeout: 30_000 });
  // nothing is on their sky until they tap Add
  expect((await queryAsUser(email, "select 1 from courses")).length).toBe(0);
  await expect(sheet.getByRole("checkbox", { name: /ENG 101/ })).toHaveAttribute("aria-checked", "true");
  await sheet.getByRole("checkbox", { name: /ENG 101/ }).click(); // one of them isn't right: leave it out
  await shot(page, "p2-check-what-was-found");
  await sheet.getByRole("button", { name: /^Add this to my sky/ }).click();
  await expect(page.locator(".dc-today[data-setup=landed]")).toBeVisible({ timeout: 30_000 });
  await expect(note(page).getByTestId("setup-words")).toContainText("BIO 110 is next");
  await expect(page.getByTestId("day-clock")).toHaveAttribute("data-state", "timeline");
  await expect(page.getByRole("button", { name: /^BIO 110, / }).first()).toBeAttached();
  await shot(page, "p3-the-classes-land");
  expect((await queryAsUser<{ name: string }>(email, "select name from courses")).map((c) => c.name)).toEqual(["BIO 110"]);
});

test("a plain sign-up lands in setup on Today, and /welcome only forwards there", async ({ page }) => {
  await signUp(page, "Dana Default", { onboarding: "app", ai: false });
  await page.waitForURL((u) => u.pathname === "/");
  await expect(page.locator(".dc-today[data-setup=meet]")).toBeVisible();
  // a phone browser, not the app: setup is one screen there too, the page never scrolls (COO, 2026-12-08)
  await expect.poll(() => page.evaluate(() => document.scrollingElement!.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(1);
  await page.goto("/welcome");
  await page.waitForURL((u) => u.pathname === "/");
  await expect(page.locator(".dc-today[data-setup]")).toBeVisible();
});

test("under 13 locks setup in the app exactly as before", async ({ page }) => {
  const email = await signUp(page, "Kid Example", { onboarding: "stay", ai: false });
  await page.goto("/");
  await page.waitForURL((u) => u.pathname === "/");
  await note(page).getByRole("button", { name: "Meet the skylings" }).click();
  await page.getByRole("dialog", { name: "Meet the skylings" }).getByRole("radio", { name: /^Ray/ }).click();
  await page.getByRole("dialog", { name: "Meet the skylings" }).getByRole("button", { name: "This one" }).click();
  await note(page).getByRole("button", { name: "About you" }).click();
  const about = page.getByRole("dialog", { name: "About you" });
  await about.getByLabel("What should I call you?").fill("Kid");
  await about.getByRole("radio", { name: /^Neither/ }).click();
  const year = new Date().getFullYear() - 10;
  await fillBirthday(about, `${year}-04-12`);
  await about.getByRole("button", { name: "Continue" }).click();
  // the one calm lock screen, and nothing of theirs kept
  await page.waitForURL("**/welcome");
  await expect(page.getByText("13", { exact: false }).first()).toBeVisible();
  const [row] = await queryAsUser<{ locked: string | null; b: string | null }>(
    email,
    "select preferences->>'ageBlockedAt' as locked, preferences->>'birthDate' as b from users where email = $1",
    [email],
  );
  expect(row.locked).toBeTruthy();
  expect(row.b).toBeNull();
  await page.goto("/");
  await page.waitForURL("**/welcome");
  expect(pool).toBeTruthy();
});

test("setup can't be finished without a connection: no finish, no skip, still in setup (the server rule is in setup-first.test.ts)", async ({ page }) => {
  const email = await toConnect(page);
  // the birthday is saved, nothing is connected: the finish never shows, and the account stays in setup
  await expect(page.getByRole("button", { name: "Go to my sky" })).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".dc-today[data-setup=connect]")).toBeVisible();
  const [row] = await queryAsUser<{ o: string }>(email, "select preferences->>'onboarding' as o from users where email = $1", [email]);
  expect(row.o).toBe("pending");
});

test("nothing to connect: tell the skyling the week in a message; only what is really saved moves setup on", async ({ page }) => {
  const email = await toConnect(page);
  await note(page).getByRole("button", { name: "Pick the first one" }).click();
  const sheet = page.getByRole("dialog", { name: "Your first connection" });
  await sheet.getByText("Nothing here works for me").click();
  await expect(sheet.getByRole("button", { name: "Talk to Nova" })).toBeVisible();
  expect(Math.round((await sheet.getByRole("button", { name: "Talk to Nova" }).boundingBox())!.height)).toBeGreaterThanOrEqual(44);
  await sheet.getByLabel("Tell Nova your week").fill("hello, nothing to see here");
  await shot(page, "m1-message-or-voice");
  await sheet.getByRole("button", { name: "Allow and send" }).click();
  // nothing was saved, so setup waits and says so (honest: no skip, no pretending)
  await expect(sheet.getByText("Nothing was added to your sky yet.", { exact: false })).toBeVisible({ timeout: 30_000 });
  await shot(page, "m2-nothing-saved-setup-waits");
  expect((await queryAsUser(email, "select 1 from courses")).length).toBe(0);
  await expect(page.locator(".dc-today[data-setup=connect]")).toBeVisible();
  // now a real week: the model saves it through set_up_schedule, and that is what lands on the wheel
  await sheet
    .getByLabel("Tell Nova your week")
    .fill('/tool set_up_schedule {"classes":[{"name":"BIO 110","days":[1,3,5],"startTime":"10:00","endTime":"10:50"}]}');
  await sheet.getByRole("button", { name: "Send" }).click();
  await expect(page.locator(".dc-today[data-setup=landed]")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("day-clock")).toHaveAttribute("data-state", "timeline");
  await expect(page.getByRole("button", { name: /^BIO 110, / }).first()).toBeAttached();
  await shot(page, "m3-the-told-week-lands");
  expect((await queryAsUser<{ name: string }>(email, "select name from courses")).map((c) => c.name)).toEqual(["BIO 110"]);
});

test("nothing to connect: the voice button starts the app's own voice bar, and a call that saves nothing leaves setup waiting", async ({ page }) => {
  // the voice service is never reached: its address is blocked here (after a pause, so the voice bar can be pictured)
  await page.route("https://api.openai.com/**", async (r) => {
    await new Promise((done) => setTimeout(done, 5_000));
    await r.abort().catch(() => undefined);
  });
  const email = await toConnect(page);
  await note(page).getByRole("button", { name: "Pick the first one" }).click();
  const sheet = page.getByRole("dialog", { name: "Your first connection" });
  await sheet.getByText("Nothing here works for me").click();
  await sheet.getByRole("button", { name: "Talk to Nova" }).click();
  await expect(sheet.getByRole("group", { name: "Talking with Nova" })).toBeVisible();
  await shot(page, "m4-voice-bar");
  // no voice service is reachable in the tests: the bar closes with a plain line, and nothing is on the sky
  await expect(sheet.getByRole("group", { name: "Talking with Nova" })).toHaveCount(0, { timeout: 30_000 });
  await expect(sheet.getByRole("alert")).toBeVisible();
  expect((await queryAsUser(email, "select 1 from courses")).length).toBe(0);
  await expect(page.locator(".dc-today[data-setup=connect]")).toBeVisible();
});

test("on a laptop the same setup sits beside the wheel", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await signUp(page, "Maya Chen", { onboarding: "stay", ai: false });
  await page.goto("/");
  await page.waitForURL((u) => u.pathname === "/");
  const wide = page.getByTestId("setup-note-wide");
  await expect(wide.getByRole("button", { name: "Meet the skylings" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: /^Message / }).first()).toBeVisible();
  expect(Math.round((await wide.getByRole("button", { name: "Meet the skylings" }).boundingBox())!.height)).toBeGreaterThanOrEqual(44);
  if (SHOTS) {
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${SHOTS}/laptop-1-meet-the-skylings-note.png` });
  }
  await ctx.close();
});

/** The button is on screen, nothing lies over it, and its note touches neither the week's tiles nor the chat bar. */
async function reachable(page: Page, button: Locator) {
  await expect(button).toBeVisible();
  await page.waitForTimeout(900); // the wheel's own motion settles
  const r = await button.evaluate((b) => {
    const box = b.getBoundingClientRect();
    const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    const note = b.closest("section")!.getBoundingClientRect();
    const shown = (e: Element) => {
      for (let x: Element | null = e; x; x = x.parentElement) {
        const cs = getComputedStyle(x);
        if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) < 0.5) return false;
      }
      const s = e.getBoundingClientRect();
      return s.width > 0 && s.height > 0;
    };
    const touches = (sel: string) =>
      [...document.querySelectorAll(sel)].filter(shown).some((e) => {
        const x = e.getBoundingClientRect();
        return x.left < note.right && note.left < x.right && x.top < note.bottom && note.top < x.bottom;
      });
    return {
      inView: box.top >= 0 && box.bottom <= window.innerHeight && box.left >= 0 && box.right <= window.innerWidth,
      uncovered: !!top && (b.contains(top) || top.contains(b)),
      tiles: touches(".dc-tile"),
      bar: touches(".dc-dock"),
    };
  });
  expect(r).toEqual({ inView: true, uncovered: true, tiles: false, bar: false });
}

// A phone's browser leaves a short window (an iPhone 13 in Safari: 390 x 664). The note used to get three lines there, with
// its one button out of view; and opened into the week, the week's tiles lay over it.
test("a phone browser's short window: every step's button is in view and uncovered; picking a skyling can wait", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const email = await signUp(page, "Maya Chen", { onboarding: "stay", ai: false });
  await page.goto("/");
  await page.waitForURL((u) => u.pathname === "/");
  const n = note(page);
  await expect(n.getByTestId("setup-step")).toHaveText("Step 1 of 3");
  await reachable(page, n.getByRole("button", { name: "Meet the skylings" }));
  // the pick is the one part that isn't needed: it can wait, and the skyling stays the app's own (Ray)
  await n.getByRole("button", { name: "Pick later" }).click();
  await expect(n.getByTestId("setup-step")).toHaveText("Step 2 of 3");
  await expect(n.getByText("I'm Ray.", { exact: false })).toBeVisible();
  await reachable(page, n.getByRole("button", { name: "About you" }));
  await n.getByRole("button", { name: "About you" }).click();
  const about = page.getByRole("dialog", { name: "About you" });
  await about.getByLabel("What should I call you?").fill("Maya");
  await about.getByRole("radio", { name: /^Classes/ }).click();
  await fillBirthday(about, "2005-04-12");
  await about.getByRole("button", { name: "Continue" }).click();
  await expect(n.getByTestId("setup-step")).toHaveText("Step 3 of 3");
  await reachable(page, n.getByRole("button", { name: "Pick the first one" }));
  await n.getByRole("button", { name: "Pick the first one" }).click();
  const sheet = page.getByRole("dialog", { name: "Your first connection" });
  await sheet.getByRole("button", { name: "Connect Canvas" }).click();
  await sheet.getByLabel("Calendar Feed link").fill(FEED);
  await sheet.getByRole("button", { name: "Connect Canvas" }).click();
  // the week is open with its tiles under it, and the note sits below them with its button
  await expect(page.locator(".dc-today[data-setup=landed]")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("day-clock")).toHaveAttribute("data-state", "timeline");
  await expect(n.getByTestId("setup-step")).not.toContainText("of 3"); // the three things are done
  await reachable(page, n.getByRole("button", { name: /^(Show me|Continue)$/ }));
  await past(n);
  await expect(page.getByTestId("day-clock")).toHaveAttribute("data-state", "clock");
  await reachable(page, n.getByRole("button", { name: "Go to my sky" }));
  // opened again while learning: the hint says how to fold it back, and the finish is still there
  await page.getByRole("button", { name: /^Today\. Now / }).click();
  await expect(page.getByTestId("day-clock")).toHaveAttribute("data-state", "timeline");
  await expect(n.getByTestId("setup-words")).toContainText("Pull the line down");
  await reachable(page, n.getByRole("button", { name: "Go to my sky" }));
  await n.getByRole("button", { name: "Go to my sky" }).click();
  await expect(page.locator(".dc-today[data-setup]")).toHaveCount(0);
  const [row] = await queryAsUser<{ o: string; c: string | null }>(
    email,
    "select preferences->>'onboarding' as o, preferences->>'companion' as c from users where email = $1",
    [email],
  );
  expect(row).toEqual({ o: "done", c: null });
  await ctx.close();
});

// On a laptop the note lives beside the wheel, and that panel steps aside while the day is open as a line. After the first
// connection the week opens, and the one way forward used to disappear with it.
test("on a laptop the note waits under the open week: the next step never disappears", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await signUp(page, "Maya Chen", { onboarding: "stay", ai: false });
  await page.goto("/");
  await page.waitForURL((u) => u.pathname === "/");
  const wide = page.getByTestId("setup-note-wide");
  const under = page.getByTestId("setup-note-open");
  await expect(under).toBeHidden(); // folded: only the note beside the wheel
  await wide.getByRole("button", { name: "Pick later" }).click();
  await wide.getByRole("button", { name: "About you" }).click();
  const about = page.getByRole("dialog", { name: "About you" });
  // by keyboard: Enter in the name box does nothing until everything needed is filled in, then it continues
  await about.getByLabel("What should I call you?").fill("Maya");
  await about.getByLabel("What should I call you?").press("Enter");
  await expect(about).toBeVisible();
  await about.getByRole("radio", { name: /^Classes/ }).click();
  await fillBirthday(about, "2005-04-12");
  await about.getByLabel("What should I call you?").press("Enter");
  await expect(about).toBeHidden();
  await wide.getByRole("button", { name: "Pick the first one" }).click();
  const sheet = page.getByRole("dialog", { name: "Your first connection" });
  await sheet.getByRole("button", { name: "Connect Canvas" }).click();
  await sheet.getByLabel("Calendar Feed link").fill(FEED);
  await sheet.getByLabel("Calendar Feed link").press("Enter");
  await expect(page.locator(".dc-today[data-setup=landed]")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("day-clock")).toHaveAttribute("data-state", "timeline");
  await reachable(page, under.getByRole("button", { name: /^(Show me|Continue)$/ }));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/laptop-2-the-week-lands.png` });
  await past(under);
  await expect(page.getByTestId("day-clock")).toHaveAttribute("data-state", "clock");
  await expect(under).toBeHidden();
  await reachable(page, wide.getByRole("button", { name: "Go to my sky" }));
  await page.getByRole("button", { name: /^Today\. Now / }).click();
  await expect(page.getByTestId("day-clock")).toHaveAttribute("data-state", "timeline");
  await reachable(page, under.getByRole("button", { name: "Go to my sky" }));
  await under.getByRole("button", { name: "Go to my sky" }).click();
  await expect(page.locator(".dc-today[data-setup]")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Maya");
  await ctx.close();
});

/** An account whose first two steps and one real class are already there: setup opens with the week landed. */
async function landedAccount(page: Page) {
  const email = await signUp(page, "Maya Chen", { onboarding: "stay", ai: false });
  await pool.query(`update users set preferences = preferences || '{"birthDate":"2005-04-12","lifeStage":"student"}'::jsonb where email = $1`, [email]);
  await queryAsUser(email, "insert into courses (user_id, name) select id, 'BIO 110' from users where email = $1", [email]);
  await page.goto("/");
  await expect(page.locator(".dc-today[data-setup=landed]")).toBeVisible();
  return email;
}
/** Past the proof line and the curious beat ("Not now"), to "Show me how to read it", which it clicks. */
async function past(scope: Locator) {
  await scope.getByRole("button", { name: /^(Show me|Continue)$/ }).click();
  const later = scope.getByRole("button", { name: "Not now" });
  const read = scope.getByRole("button", { name: "Show me how to read it" });
  await expect(later.or(read)).toBeVisible();
  if (await later.isVisible()) await later.click();
  await read.click();
}
const SHORT_PHONE = { viewport: { width: 390, height: 664 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };

// The old welcome ended on one calm ask for notifications; setup on Today didn't ask at all (owner, 2026-11-16: add it).
test("setup's last beat asks for notifications once; Not now is remembered on the device", async ({ browser }) => {
  const ctx = await browser.newContext(SHORT_PHONE);
  const page = await ctx.newPage();
  // a browser that hasn't said yes or no yet (headless Chromium always reports "denied")
  await page.addInitScript(() => Object.defineProperty(Notification, "permission", { get: () => "default" }));
  const email = await landedAccount(page);
  const n = note(page);
  await past(n);
  await n.getByRole("button", { name: "Go to my sky" }).click();
  await expect(page.locator(".dc-today[data-setup=notify]")).toBeVisible();
  await expect(n.getByTestId("setup-words")).toContainText("Want my check-ins as notifications?");
  await expect(n.getByTestId("setup-words")).toContainText("Quiet at night.");
  await expect(n.getByTestId("setup-step")).toHaveCount(0);
  await reachable(page, n.getByRole("button", { name: "Turn on notifications" }));
  const later = n.getByRole("button", { name: "Not now" });
  await reachable(page, later);
  expect(Math.round((await later.boundingBox())!.height)).toBeGreaterThanOrEqual(44);
  await shot(page, "phone-notify-ask");
  await later.click();
  await expect(page.locator(".dc-today[data-setup]")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Maya");
  expect((await queryAsUser<{ o: string }>(email, "select preferences->>'onboarding' as o from users where email = $1", [email]))[0].o).toBe("done");

  // setup again on the same device: it goes straight to the sky, never asked twice after "Not now"
  await pool.query(`update users set preferences = preferences || '{"onboarding":"pending"}'::jsonb where email = $1`, [email]);
  await page.goto("/");
  await expect(page.locator(".dc-today[data-setup=landed]")).toBeVisible();
  await past(n);
  await n.getByRole("button", { name: "Go to my sky" }).click();
  await expect(page.locator(".dc-today[data-setup]")).toHaveCount(0);
  await ctx.close();
});

test("notifications the browser blocks never hold setup: it says so and lands on the sky (a laptop)", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  // not answered yet when setup looks; the browser's own question then comes back "denied" (as headless Chromium answers)
  await page.addInitScript(() => Object.defineProperty(Notification, "permission", { get: () => "default" }));
  await landedAccount(page);
  // the week has opened; "Show me how to read it" folds it back, and the note is beside the wheel again
  await expect(page.getByTestId("day-clock")).toHaveAttribute("data-state", "timeline");
  await past(page.getByTestId("setup-note-open"));
  await expect(page.getByTestId("day-clock")).toHaveAttribute("data-state", "clock");
  const n = page.getByTestId("setup-note-wide");
  await n.getByRole("button", { name: "Go to my sky" }).click();
  await expect(page.locator(".dc-today[data-setup=notify]")).toBeVisible();
  await reachable(page, n.getByRole("button", { name: "Turn on notifications" }));
  await reachable(page, n.getByRole("button", { name: "Not now" }));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/laptop-notify-ask.png` });
  await n.getByRole("button", { name: "Turn on notifications" }).click();
  await expect(page.getByText("They're blocked for Skylings in this browser's settings.")).toBeVisible();
  await expect(page.locator(".dc-today[data-setup]")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Maya");
  await ctx.close();
});

test("an iPhone outside the installed app is told the one step, and a device that can't get them isn't asked", async ({ browser }) => {
  // Safari on an iPhone has no push until Skylings is on the Home Screen
  const ctx = await browser.newContext({
    ...SHORT_PHONE,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1",
  });
  const page = await ctx.newPage();
  await page.addInitScript(() => Reflect.deleteProperty(window, "PushManager"));
  await landedAccount(page);
  const n = note(page);
  await past(n);
  await n.getByRole("button", { name: "Go to my sky" }).click();
  await expect(page.locator(".dc-today[data-setup=notify]")).toBeVisible();
  await expect(n.getByTestId("setup-words")).toContainText("tap Share, then Add to Home Screen");
  await expect(n.getByRole("button", { name: "Turn on notifications" })).toHaveCount(0);
  const go = n.getByRole("button", { name: "Go to my sky" });
  await reachable(page, go);
  await go.click();
  await expect(page.locator(".dc-today[data-setup]")).toHaveCount(0);
  await ctx.close();

  // any other device without push (an Android browser here) isn't asked: straight to its sky
  const plain = await browser.newContext({
    ...SHORT_PHONE,
    userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
  });
  const p2 = await plain.newPage();
  await p2.addInitScript(() => Reflect.deleteProperty(window, "PushManager"));
  await landedAccount(p2);
  await past(note(p2));
  await note(p2).getByRole("button", { name: "Go to my sky" }).click();
  await expect(p2.locator(".dc-today[data-setup]")).toHaveCount(0);
  await plain.close();
});

// First-run spec B4 (owner's yes, 2026-12-01): a person from the waitlist already gave their birthday, so only the skyling comes
// before the connection (two taps from the first note to it), and their name and what fills their week are asked after the sky
// lands, filled in from it. The birthday stays required by the server before finishing.
test("a waitlist person goes from the first note to the connection in 2 taps; name and week come after, filled in from the connection", async ({ page }) => {
  const email = await signUp(page, "Maya Chen", { onboarding: "stay", ai: false });
  await pool.query(`update users set preferences = preferences || '{"birthDate":"2005-04-12"}'::jsonb where email = $1`, [email]);
  await page.goto("/");
  await page.waitForURL((u) => u.pathname === "/");
  await expect(note(page).getByTestId("setup-step")).toHaveText("Step 1 of 2");
  await note(page).getByRole("button", { name: "Pick later" }).click(); // tap 1
  await expect(note(page).getByTestId("setup-step")).toHaveText("Step 2 of 2");
  await note(page).getByRole("button", { name: "Pick the first one" }).click(); // tap 2: the connection sheet
  const sheet = page.getByRole("dialog", { name: "Your first connection" });
  await expect(sheet).toBeVisible();
  await sheet.getByRole("button", { name: "Connect Canvas" }).click();
  await sheet.getByLabel("Calendar Feed link").fill(FEED);
  await sheet.getByRole("button", { name: "Connect Canvas" }).click();
  await expect(note(page).getByTestId("setup-step")).toHaveText("What I noticed", { timeout: 30_000 });
  await note(page).getByRole("button", { name: "Show me", exact: true }).click();
  await note(page).getByRole("button", { name: "Not now" }).click();
  // asked after the sky landed, and filled in: their name from the account, classes because Canvas brought classes
  await expect(note(page).getByTestId("setup-step")).toHaveText("One last thing");
  await expect(note(page).getByTestId("setup-words")).toContainText("I have you as Maya, with classes filling your week. Is that right?");
  await shot(page, "14-one-last-thing");
  await note(page).getByRole("button", { name: "Yes, that's right" }).click();
  await shown(page, "Show me how to read it").click();
  await shown(page, "Go to my sky").click();
  await expect(page.locator(".dc-today[data-setup]")).toHaveCount(0);
  const [row] = await queryAsUser<{ b: string; l: string }>(
    email,
    "select preferences->>'birthDate' as b, preferences->>'lifeStage' as l from users where email = $1",
    [email],
  );
  expect(row).toEqual({ b: "2005-04-12", l: "student" });
});

// First-run spec B5 (owner's yes, 2026-12-01): before the notification ask, if the sky has a real idea with a fix, the skyling offers
// it once; one tap does it, with Undo and a star. With nothing real the beat is skipped (every other test here goes straight on).
test("one real thing done before setup ends: offered once, one tap does it, Undo takes it back", async ({ browser }) => {
  const ctx = await browser.newContext(SHORT_PHONE);
  const page = await ctx.newPage();
  const email = await landedAccount(page);
  await queryAsUser(
    email,
    `insert into assignments (user_id, course_id, title, kind, due_at, due_all_day, status, source, dedupe_key)
     select u.id, c.id, 'Lab report 1', 'assignment', now() + interval '30 hours', false, 'todo', 'manual', 'e2e-lab-1'
     from users u join courses c on c.user_id = u.id where u.email = $1`,
    [email],
  );
  await page.goto("/");
  await expect(page.locator(".dc-today[data-setup=landed]")).toBeVisible();
  const n = note(page);
  await past(n);
  await n.getByRole("button", { name: "Go to my sky" }).click();
  // the one real thing: from the sky's own idea (a due date and free time), named with its words
  await expect(n.getByTestId("setup-step")).toHaveText("One thing, done");
  await expect(n.getByTestId("setup-words")).toContainText("Lab report 1");
  const events = () => queryAsUser<{ title: string }>(email, "select title from calendar_events");
  expect(await events()).toEqual([]); // nothing is booked until they tap
  await reachable(page, n.getByRole("button", { name: "Block an hour" }));
  await shot(page, "15-one-thing-done");
  await n.getByRole("button", { name: "Block an hour" }).click();
  await expect(n.getByRole("button", { name: "Undo" })).toBeVisible();
  expect((await events()).map((e) => e.title)).toEqual(["Work on Lab report 1"]);
  await n.getByRole("button", { name: "Undo" }).click();
  await expect(n.getByTestId("setup-words")).toContainText("Undone");
  expect(await events()).toEqual([]);
  // offered once: going on finishes setup (no notification ask is due in this browser), and it does not come back
  await n.getByRole("button", { name: "Go on" }).click();
  await expect(page.locator(".dc-today[data-setup]")).toHaveCount(0);
  await ctx.close();
});

// First-run spec B6: the skyling speaks each note at an easy pace the first time; the button is there at once, a tap shows all of it,
// a screen reader gets the whole line, and reduced motion shows it whole.
test("the skyling speaks at its own pace: words arrive one by one, a tap shows all, reduced motion shows them whole", async ({ browser }) => {
  const ctx = await browser.newContext(SHORT_PHONE);
  const page = await ctx.newPage();
  await signUp(page, "Maya Chen", { onboarding: "stay", ai: false });
  await page.goto("/");
  await page.waitForURL((u) => u.pathname === "/");
  const n = note(page);
  await n.getByRole("button", { name: "Pick later" }).click(); // the next note is new on this screen
  const words = n.getByTestId("setup-words");
  // the whole line is in the page for a screen reader from the first moment
  await expect(words).toContainText("What should I call you, and when's your birthday?");
  // the button never waits for the words
  await expect(n.getByRole("button", { name: "About you" })).toBeVisible();
  // some words are still to come, then a tap shows the rest at once
  await expect.poll(() => words.locator("span.opacity-0").count(), { intervals: [25], timeout: 2000 }).toBeGreaterThan(0);
  await words.click();
  await expect(words.locator("span.opacity-0")).toHaveCount(0);
  await ctx.close();

  const calm = await browser.newContext({ ...SHORT_PHONE, reducedMotion: "reduce" });
  const p2 = await calm.newPage();
  await signUp(p2, "Maya Chen", { onboarding: "stay", ai: false });
  await p2.goto("/");
  await p2.waitForURL((u) => u.pathname === "/");
  await note(p2).getByRole("button", { name: "Pick later" }).click();
  // reduced motion: the words are whole at once
  await expect(note(p2).getByTestId("setup-words").locator("span.opacity-0")).toHaveCount(0);
  await expect(note(p2).getByTestId("setup-words")).toContainText("What should I call you");
  await calm.close();
});
