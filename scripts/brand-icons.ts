/**
 * Renders the link preview (the share picture) from the owner's pixel sun. Playwright screenshots the SVG.
 *
 *   npx tsx scripts/brand-icons.ts
 *
 * It writes public/brand/lifeflow-social.png only. The icons are the pixel sun already; see socialSvg() below.
 */
import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium, type Browser } from "playwright";

const ROOT = path.resolve(__dirname, "..");
type Job = { file: string; width: number; height?: number; svg: string; transparent?: boolean };

/**
 * The link preview (1200 x 630), drawn from the current art (owner, 2026-12-07: "the very old scratched logo" is retired):
 * the owner's pixel sun, which is public/brand/lifeflow-mark-512.png, placed at its own size (1 to 1, so every pixel lands
 * on a screen pixel), on the night-blue ground, with "Skylings" in the display face and the line under it.
 *
 * The icon files themselves (public/brand, public/icons, src/app/icon.png, the Mac and iPhone icons) are the pixel sun
 * and are NOT generated here: the old smooth-sun generator that used to write them was removed so that running this
 * script can never put the retired mark back over them.
 */
function socialSvg(): string {
  const w = 1200;
  const h = 630;
  const sun = readFileSync(path.join(ROOT, "public/brand/lifeflow-mark-512.png")).toString("base64");
  const tile = 512;
  const tx = 96;
  const ty = (h - tile) / 2;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`,
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b3263"/><stop offset="1" stop-color="#0b1a3a"/></linearGradient></defs>`,
    `<rect width="${w}" height="${h}" fill="url(#g)"/>`,
    `<image x="${tx}" y="${ty}" width="${tile}" height="${tile}" href="data:image/png;base64,${sun}" style="image-rendering:pixelated"/>`,
    `<text x="${tx + tile + 64}" y="${h / 2 + 24}" font-family="Fraunces, Georgia, serif" font-size="136" font-weight="500" letter-spacing="-4" fill="#ffffff">Skylings</text>`,
    `<text x="${tx + tile + 68}" y="${h / 2 + 88}" font-family="Inter, system-ui, sans-serif" font-size="34" fill="#ffffff" fill-opacity="0.82">Your whole week on one sky.</text>`,
    `</svg>`,
  ].join("");
}

const JOBS: Job[] = [{ file: "public/brand/lifeflow-social.png", width: 1200, height: 630, svg: socialSvg() }];

/** Google's Fraunces for the social picture when the network allows it; Georgia otherwise. */
const FONT_LINK = `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500&display=swap">`;

export async function renderPng(browser: Browser, svg: string, width: number, height: number, transparent = false): Promise<Buffer> {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  try {
    await page.setContent(`<!doctype html><html><head>${FONT_LINK}</head><body style="margin:0;background:transparent">${svg}</body></html>`, {
      waitUntil: "load",
    });
    await page.evaluate(() => document.fonts.ready).catch(() => undefined);
    return await page.screenshot({ type: "png", omitBackground: transparent, clip: { x: 0, y: 0, width, height } });
  } finally {
    await page.close();
  }
}

async function main() {
  const browser = await chromium.launch();
  try {
    for (const job of JOBS) {
      const height = job.height ?? job.width;
      const png = await renderPng(browser, job.svg, job.width, height, job.transparent);
      const out = path.join(ROOT, job.file);
      await mkdir(path.dirname(out), { recursive: true });
      await writeFile(out, png);
      console.log(`${job.file}  ${job.width}x${height}  ${(png.length / 1024).toFixed(0)} KB`);
    }
  } finally {
    await browser.close();
  }
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
