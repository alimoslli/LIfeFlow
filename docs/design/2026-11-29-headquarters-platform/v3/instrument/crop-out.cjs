// Crops the part of the front door the push-in frame shows (about the portal, 1.9x).
const { chromium } = require('/workspace/LIfeFlow/node_modules/playwright');
(async () => {
  const s = 1.9, ox = 1308, oy = 172;
  const clip = { x: ox - ox / s, y: oy - oy / s, width: 1440 / s, height: 900 / s };
  const b = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await p.goto('file://' + __dirname + '/front-door.html');
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(500);
  await p.screenshot({ path: __dirname + '/_push.png', clip });
  await b.close();
})();
