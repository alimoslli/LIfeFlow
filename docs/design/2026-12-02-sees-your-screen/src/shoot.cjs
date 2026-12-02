const { chromium } = require("/workspace/LIfeFlow/node_modules/playwright-core");
const names = ["00-first-time","01-call","02-answer","03-lasso-canvas","04-lasso-shifts","05-put-on-sky","06-landed","07-connect-dots","08-pointing","09-laptop-browser","10-phone","11-personality"];
(async () => {
  const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome", args: ["--no-sandbox"] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.on("pageerror", e => console.log("ERR", e.message));
  for (const n of (process.argv[2] ? [process.argv[2]] : names)) {
    await p.goto("file://" + process.argv[3] + "/scenes.html?s=" + n);
    await p.waitForSelector("body[data-ready]");
    await p.screenshot({ path: process.argv[4] + "/" + n + ".png" });
    console.log("ok", n);
  }
  await b.close();
})();
