import { expect, type Page } from "@playwright/test";
import { afterSignUp, pool, skipSetup } from "./helpers";
import { insertCard } from "./hq-cards-helpers";

export const ADMIN_EMAIL = "admin-owner@example.com"; // matches ADMIN_EMAILS in playwright.config.ts

/** Signs up the owner (the admin address), with the authenticator marked on so the admin area lets him in. */
export async function signInOwner(page: Page) {
  await pool.query("delete from users where email = $1", [ADMIN_EMAIL]);
  await page.goto("/signup");
  await pool.query("delete from rate_limit_buckets where key like 'signup:ip:%'");
  await page.getByLabel("Email").fill(ADMIN_EMAIL);
  await page.getByLabel("Password").fill("correct horse battery");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(afterSignUp);
  await pool.query(`update users set name = 'Owner Olu', preferences = preferences || '{"birthDate":"1990-06-15"}'::jsonb where email = $1`, [ADMIN_EMAIL]);
  await skipSetup(page);
  await pool.query("update users set totp_enabled_at = now() where email = $1", [ADMIN_EMAIL]);
}

export const CATCH_UP = "The app's chat broke for 10 minutes, it's fixed. Training's on track.";
export const ASK = "Study with me is ready. Can I post it Monday 7:30 PM?";

/** A small real-shaped room: the COO's catch-up, one card, the CTO's two quick ones, his reply, the CMO's answer. */
export async function seedRoom() {
  await pool.query("truncate hq_room_messages, hq_activity, hq_approvals, hq_missions, hq_chats, hq_briefs cascade");
  await pool.query("insert into hq_briefs (body) values ($1)", [CATCH_UP]);
  const cardId = await insertCard({ role: "marketing", kind: "publish", title: ASK, createdAt: new Date(Date.now() - 50 * 60_000).toISOString() });
  const at = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
  const cto = await pool.query(
    `insert into hq_room_messages (chat, from_role, kind, body, created_at) values
       ('room', 'developer', 'text', 'My fault, the app''s chat broke for 10 minutes.', $1),
       ('room', 'developer', 'text', 'Fixed now. Nothing for you.', $2) returning id`,
    [at(40), at(39)],
  );
  await pool.query(
    `insert into hq_room_messages (chat, from_role, kind, body, reply_to, created_at) values ('room', 'owner', 'reply', 'Thanks. Will it happen again?', $1, $2)`,
    [cto.rows[1].id, at(38)],
  );
  await pool.query(
    `insert into hq_room_messages (chat, from_role, kind, body, created_at) values
       ('room', 'developer', 'text', 'Shouldn''t. A new check catches it first.', $1),
       ('room', 'marketing', 'text', 'Got it, on it. I''ll cut the slow start before Monday.', $2)`,
    [at(37), at(36)],
  );
  // A held message never shows anywhere.
  await pool.query(
    `insert into hq_room_messages (chat, from_role, kind, body, held, held_reason, created_at) values ('room', 'qa', 'text', 'Status: 4/4 suites green; PR #12 merged.', true, 'voice:report', $1)`,
    [at(35)],
  );
  return { cardId };
}

/**
 * Replaces the browser's speech with a recorder before any page script runs: `window.__spoken` lists every text read
 * aloud, so a spec can prove nothing plays until a tap. Each utterance "finishes" after 400 ms.
 */
export async function stubSpeech(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __spoken: string[]; __cancels: number };
    w.__spoken = [];
    w.__cancels = 0;
    class Utterance {
      text: string;
      lang = "";
      rate = 1;
      voice: unknown = null;
      onboundary: ((e: { charIndex: number; charLength: number }) => void) | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    const voices = [
      { name: "Fred", lang: "en-US", localService: true, default: true, voiceURI: "fred" },
      { name: "Samantha (Enhanced)", lang: "en-US", localService: true, default: false, voiceURI: "samantha" },
    ];
    let live: Utterance | null = null;
    const synth = {
      speak(u: Utterance) {
        w.__spoken.push(u.text);
        live = u;
        setTimeout(() => u.onboundary?.({ charIndex: Math.floor(u.text.length / 2), charLength: 3 }), 100);
        setTimeout(() => {
          if (live === u) {
            live = null;
            u.onend?.();
          }
        }, 400);
      },
      cancel() {
        w.__cancels++;
        const u = live;
        live = null;
        u?.onend?.();
      },
      getVoices: () => voices,
      speaking: false,
      paused: false,
      pending: false,
      addEventListener() {},
      removeEventListener() {},
    };
    Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
    Object.defineProperty(window, "SpeechSynthesisUtterance", { value: Utterance, configurable: true });
  });
}

export const spoken = (page: Page) => page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken);
export const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);

/** Every visible button and link in HQ's own screens is at least 44 by 44 px. */
export async function bigTargets(page: Page) {
  const small = await page.evaluate(() =>
    [...document.querySelectorAll(".hq-app main button, .hq-app main a, .hq-dock a")]
      .filter((el) => (el as HTMLElement).offsetParent !== null)
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 0 && (r.width < 43.5 || r.height < 43.5))
      .map(({ el, r }) => `${el.textContent?.trim() || el.getAttribute("aria-label")} ${Math.round(r.width)}x${Math.round(r.height)}`),
  );
  expect(small, small.join("\n")).toEqual([]);
}

/** No two of the given boxes overlap (bubbles, the talk bar, the dock). */
export async function noOverlap(page: Page, selector: string) {
  const hits = await page.evaluate((sel) => {
    const boxes = [...document.querySelectorAll(sel)]
      .filter((el) => (el as HTMLElement).offsetParent !== null || getComputedStyle(el).position === "fixed")
      .map((el) => ({ name: (el.getAttribute("data-testid") || el.className).toString().slice(0, 40), r: el.getBoundingClientRect() }));
    const out: string[] = [];
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i].r;
        const b = boxes[j].r;
        if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push(`${boxes[i].name} x ${boxes[j].name}`);
      }
    return out;
  }, selector);
  expect(hits, hits.join("\n")).toEqual([]);
}

/** Replaces the browser's dictation with a script: it "hears" `window.__dictate` word by word, and counts every start. */
export async function stubDictation(page: Page, words: string) {
  await page.addInitScript((said) => {
    const w = window as unknown as { __dictate: string; __recStarts: number; webkitSpeechRecognition: unknown; SpeechRecognition: unknown };
    w.__dictate = said;
    w.__recStarts = 0;
    type Ev = { resultIndex: number; results: ({ transcript: string }[] & { isFinal: boolean })[] };
    class Rec {
      lang = "";
      interimResults = false;
      continuous = false;
      onresult: ((e: Ev) => void) | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      t: ReturnType<typeof setInterval> | undefined;
      emit(text: string, isFinal: boolean) {
        this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal })] });
      }
      start() {
        w.__recStarts++;
        const all = w.__dictate.split(" ");
        let i = 0;
        this.t = setInterval(() => {
          i++;
          this.emit(all.slice(0, i).join(" "), false);
          if (i >= all.length) clearInterval(this.t);
        }, 40);
      }
      stop() {
        clearInterval(this.t);
        this.emit(w.__dictate, true);
        setTimeout(() => this.onend?.(), 20);
      }
    }
    // Newer Chromium also has the unprefixed name, which the page tries first.
    w.SpeechRecognition = Rec;
    w.webkitSpeechRecognition = Rec;
  }, words);
}
export const recStarts = (page: Page) => page.evaluate(() => (window as unknown as { __recStarts: number }).__recStarts);
