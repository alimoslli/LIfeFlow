// LifeFlow Headquarters, direction "Spatial HQ". Pictures only: writes the HTML here and renders PNGs.
// Run: node docs/design/2026-11-29-headquarters-platform/v3/spatial/build.cjs [name...]
const fs = require('fs');
const path = require('path');
const { chromium } = require('/workspace/LIfeFlow/node_modules/playwright');

const DIR = __dirname;
const SCREENS = ['front-door', 'transition', 'management'];

(async () => {
  const want = process.argv.slice(2);
  const names = want.length ? want : SCREENS;
  if (names.includes('transition')) {
    // The transition's hall: the front door pushed in 1.42x toward the CMO door (1366, 450), blurred and darkened.
    const sharp = require('/workspace/LIfeFlow/node_modules/sharp');
    const k = 1.42, ox = 1366 * 2, oy = 450 * 2;
    const W = Math.round(2880 * k), H = Math.round(1800 * k);
    await sharp(path.join(DIR, 'front-door-laptop.png'))
      .resize(W, H)
      .extract({ left: Math.round(ox * k - ox), top: Math.round(oy * k - oy), width: 2880, height: 1800 })
      .blur(12)
      .modulate({ brightness: 0.34, saturation: 0.8 })
      .jpeg({ quality: 88 })
      .toFile(path.join(DIR, '_hall-pushed.jpg'));
  }
  for (const name of names) {
    // The 3D hall and the blurred layers crash the default GPU path at 2x in this container; swiftshader renders it.
    const args = name !== 'management' ? ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] : ['--no-sandbox'];
    const browser = await chromium.launch({ args });
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    delete require.cache[require.resolve(`./${name}.cjs`)];
    const { html } = require(`./${name}.cjs`);
    const file = path.join(DIR, `${name}.html`);
    fs.writeFileSync(file, html);
    const page = await ctx.newPage();
    await page.goto('file://' + file);
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => Promise.all([...document.images].map((i) => (i.complete ? 0 : new Promise((r) => (i.onload = i.onerror = r))))));
    await page.waitForTimeout(400);
    const broken = await page.evaluate(() => [...document.images].filter((i) => !i.naturalWidth).map((i) => i.src));
    if (broken.length) console.log('BROKEN', name, broken);
    // Captured in four tiles and stitched: a whole 2x capture of a page this layered crashes the renderer here.
    const sharp = require('/workspace/LIfeFlow/node_modules/sharp');
    const tiles = [];
    for (const [x, y] of [[0, 0], [720, 0], [0, 450], [720, 450]]) {
      const buf = await page.screenshot({ clip: { x, y, width: 720, height: 450 } });
      tiles.push({ input: buf, left: x * 2, top: y * 2 });
    }
    await sharp({ create: { width: 2880, height: 1800, channels: 4, background: '#0c100e' } })
      .composite(tiles)
      .png()
      .toFile(path.join(DIR, `${name}-laptop.png`));
    await page.close();
    console.log('wrote', `${name}-laptop.png`);
    await browser.close();
  }
})();
