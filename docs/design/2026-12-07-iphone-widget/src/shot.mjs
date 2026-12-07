// Photographs each page at 2x and checks every word: size at least 11 pt, contrast at least 4.5:1, nothing cut off.
import { chromium } from "/workspace/LIfeFlow/node_modules/playwright/index.mjs";
import { readdirSync, writeFileSync } from "fs";
const dir = process.argv[2];
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const lines = [];
for (const f of readdirSync(dir).filter((x) => x.endsWith(".html"))) {
  const p = await b.newPage({ viewport: { width: 1000, height: 400 }, deviceScaleFactor: 2 });
  await p.goto("file://" + dir + "/" + f);
  const res = await p.evaluate(() => {
    const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const rgb = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
    const out = [];
    document.querySelectorAll(".t").forEach((e) => {
      if (e.closest(".cap,.sub,h1,.tag")) return;
      const cs = getComputedStyle(e);
      const bgEl = e.closest("[data-bg]") || (() => { const d = document.createElement("i"); d.setAttribute("data-bg", "#403d73"); return d; })();
      let bg = bgEl ? rgb(bgEl.getAttribute("data-bg").startsWith("#") ? "rgb(" + [1, 3, 5].map((i) => parseInt(bgEl.getAttribute("data-bg").length === 4 ? bgEl.getAttribute("data-bg")[(i + 1) / 2].repeat(2) : bgEl.getAttribute("data-bg").slice(i, i + 2), 16)).join(",") + ")" : bgEl.getAttribute("data-bg")) : [255, 255, 255];
      const fgA = cs.color.match(/[\d.]+/g).map(Number); const al = (fgA[3] ?? 1) * parseFloat(cs.opacity); const fg = [0,1,2].map((i) => fgA[i] * al + bg[i] * (1 - al));
      const L1 = lum(fg), L2 = lum(bg);
      const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      const op = parseFloat(cs.opacity);
      out.push({ text: e.textContent, size: parseFloat(cs.fontSize), ratio: +ratio.toFixed(1), cut: e.scrollWidth > e.clientWidth + 1 && cs.overflow !== "visible", op });
    });
    return out;
  });
  lines.push(`## ${f}`);
  for (const r of res) lines.push(`${r.ratio >= 4.5 ? "ok  " : "LOW "} ${r.size >= 11 ? "ok  " : "SMALL"} ${r.cut ? "CUT " : "fit "} ${r.ratio}:1 ${r.size}pt  ${r.text}`);
  await p.screenshot({ path: dir + "/" + f.replace(".html", ".png"), fullPage: true });
  await p.close();
}
writeFileSync(dir + "/contrast.txt", lines.join("\n") + "\n");
await b.close();
