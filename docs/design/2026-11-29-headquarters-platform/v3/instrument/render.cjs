const { chromium } = require('/workspace/LIfeFlow/node_modules/playwright');
(async () => {
  const names = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  for (const n of names) {
    await p.goto('file://' + __dirname + '/' + n + '.html');
    await p.evaluate(() => document.fonts.ready);
    await p.evaluate(() => Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }))));
    await p.waitForTimeout(400);
    await p.screenshot({ path: __dirname + '/' + n + '.png' });
  }
  await b.close();
})();
