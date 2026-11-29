
const cto = H_("cto");
const BASE_EXTRA = `.field{position:absolute;inset:0}.dust{position:absolute;left:0;top:0}button{display:block}`;
const photo = (d: number) => youImg(d);
const faces = (h: Head, d = 28, ov = -2) => h.team.slice(0, 4).map((m) => `<span style="margin-right:${ov}px;display:flex">${av(m, h.fill, d, m.working)}</span>`).join("");
const sky = (seed: number) => `<div class="sky"></div>${dust(seed, 130, () => false)}`;
const firstName = (m: Member) => m.name.split(" ")[0];

// ============================================================ B1: the tower (lit windows)
const T = { y0: 254, step: 104, h: 84 };
const T_ORDER = ["cto", "design", "cfo", "qa", "ai", "cmo", "fb", "res"];
function tower(picked: string | null) {
  const wins = T_ORDER.map((k, i) => {
    const h = H_(k), col = i % 2, row = Math.floor(i / 2);
    const x = col ? 200 : 30, y = T.y0 + row * T.step;
    return `<button class="win${h.working ? " lit" : ""}${picked === k ? " picked" : ""}" style="left:${x}px;top:${y}px">
      <span class="wt"><span class="disc" style="--f:${h.fill};width:38px;height:38px">${icon(h.icon, 32)}</span><b>${h.title}</b></span>
      <span class="wb"><span class="wf">${h.team.length ? faces(h, 28, -3) : `<em>On their own</em>`}</span>${h.working ? `<i class="sun"></i>` : ""}</span></button>`;
  }).join("");
  const slabs = [0, 1, 2, 3].map((r) => `<i class="slab" style="top:${T.y0 + r * T.step - 9}px"></i>`).join("");
  return `<div class="field">
   <i class="mast"></i><i class="mastlight"></i>
   <i class="roofglow"></i>
   <div class="onroof">${photo(66)}</div>
   <i class="roof"></i>
   <div class="facade"></div>
   ${slabs}
   <div class="pent"><span class="disc" style="--f:${COO.fill};width:42px;height:42px">${icon("flag", 32)}</span><div class="col"><b>COO</b><span>Maya Lin</span></div><i class="sun" style="margin-left:auto"></i></div>
   ${wins}<i class="base"></i></div>`;
}
const T_CSS = BASE_EXTRA + `
.roofglow{position:absolute;left:95px;top:90px;width:200px;height:120px;background:radial-gradient(closest-side,rgb(255 210 94 / .38),transparent)}
.onroof{position:absolute;left:162px;top:100px}
.roof{position:absolute;left:34px;top:168px;width:322px;height:14px;border-radius:7px;background:linear-gradient(180deg,#4a6ca4,#2d4d84);box-shadow:inset 0 1px 0 #fff4,0 6px 18px -4px #0008}
.mast{position:absolute;left:66px;top:128px;width:3px;height:42px;background:#6f8bbd}
.mastlight{position:absolute;left:62px;top:122px;width:11px;height:11px;border-radius:50%;background:#ffd25e;box-shadow:0 0 12px 4px rgb(255 210 94 / .6)}
.facade{position:absolute;left:18px;top:180px;width:354px;height:488px;border-radius:12px 12px 4px 4px;background:linear-gradient(180deg,#223c68,#192f55);box-shadow:inset 0 1px 0 #fff2,0 0 0 1px rgb(255 255 255 / .1),0 20px 40px -14px #000a}
.slab{position:absolute;left:18px;width:354px;height:3px;background:rgb(255 255 255 / .09)}
.pent{position:absolute;left:30px;top:190px;width:330px;height:54px;border-radius:18px 18px 6px 6px;display:flex;align-items:center;gap:12px;padding:0 16px 0 6px;color:#262320;
 background:linear-gradient(180deg,#fff3d0,#ffdc8c);box-shadow:inset 0 1px 0 #fff,0 0 30px 4px rgb(255 210 94 / .38)}
.pent b{font-size:17px;line-height:1.1}.pent span:not(.disc){font-size:13.5px;opacity:.75;line-height:1.1}
.win{box-sizing:border-box;position:absolute;width:160px;height:${T.h}px;border-radius:20px 20px 6px 6px;padding:9px 10px 8px;display:flex;flex-direction:column;justify-content:space-between;
 background:linear-gradient(180deg,#38598f,#2c4b7e);box-shadow:inset 0 1px 0 #fff3,0 0 0 1px rgb(255 255 255 / .1);color:var(--tx)}
.win .wt{display:flex;align-items:center;gap:9px}.win b{font-size:14px;line-height:1.15;font-weight:650}
.win .wb{display:flex;align-items:center;justify-content:space-between;min-height:30px}.win .wf{display:flex}.win em{font-style:normal;font-size:13px;color:#c8d3e4}
.win.lit{color:#262320;background:linear-gradient(180deg,#fff0c2,#ffd780);box-shadow:inset 0 1px 0 #fff,0 0 28px 3px rgb(255 210 94 / .4)}
.win.lit .mav{box-shadow:0 0 0 2px #fff0c2}
.win .mav{box-shadow:0 0 0 2px #2f4f84}
.sun{display:block;width:12px;height:12px;border-radius:50%;background:#ffb43c;box-shadow:0 0 0 3px rgb(255 180 60 / .25)}
.win:not(.lit) .mav{opacity:.92}
.win.picked{box-shadow:0 0 0 3px #fff,0 0 0 8px rgb(255 228 154 / .45),0 0 30px 6px rgb(255 210 94 / .5)}
.base{position:absolute;left:8px;top:664px;width:374px;height:10px;border-radius:5px;background:linear-gradient(180deg,#3b5c92,#243f6d);box-shadow:0 12px 24px -6px #000a}
`;
const teamB1 = (h: Head) => `<div class="rooms">${h.team.map((m) => `<div class="room${m.working ? " lit" : ""}">${av(m, h.fill, 38, false)}<div class="col"><b>${firstName(m)}</b><span>${m.job}</span></div></div>`).join("")}</div>`;
const T_CSS2 = `.rooms{display:grid;grid-template-columns:1fr 1fr;gap:10px}.room{display:flex;gap:10px;align-items:flex-start;padding:10px;min-height:76px;border-radius:18px 18px 6px 6px;background:linear-gradient(180deg,#38598f,#2c4b7e);box-shadow:inset 0 1px 0 #fff3}
.room b{font-size:16px;font-weight:650}.room span:not(.mav){font-size:13px;line-height:1.25;color:#d6dfee;margin-top:2px}
.room.lit{background:linear-gradient(180deg,#fff0c2,#ffd780);color:#262320;box-shadow:inset 0 1px 0 #fff,0 0 20px 2px rgb(255 210 94 / .3)}.room.lit span:not(.mav){color:#4a3d22}.room .mav{box-shadow:none}`;

// ============================================================ B2: the light string (lanterns + bulbs)
const G_L = ["cto", "qa", "ai", "res"], G_R = ["design", "cfo", "cmo", "fb"];
const sx = (y: number) => 195 + 11 * Math.sin((y - 250) / 34);
function garland(picked: string | null) {
  let cords = "", bulbs = "", tiles = "", path = "";
  for (let y = 250; y <= 700; y += 4) path += (y === 250 ? "M" : "L") + f1(sx(y)) + " " + y + " ";
  const place = (k: string, col: number, i: number) => {
    const h = H_(k), x = col ? 216 : 14, y = (col ? 326 : 276) + i * 100, my = y + 30;
    const ex = col ? x : x + 160;
    cords += `<line x1="${f1(sx(my))}" y1="${my}" x2="${ex}" y2="${my}" stroke="#ffe49a" stroke-opacity=".7" stroke-width="1.6"/><circle cx="${f1(sx(my))}" cy="${my}" r="3.5" fill="#ffe49a"/>`;
    h.team.forEach((m, j) => {
      const bx = x + 26 + j * 36, by = y + 60 + 26;
      cords += `<line x1="${bx}" y1="${y + 60}" x2="${bx}" y2="${by - 8}" stroke="#d8e4ff" stroke-opacity=".45" stroke-width="1"/>`;
      bulbs += `${m.working ? `<circle cx="${bx}" cy="${by}" r="17" fill="url(#bg-${h.key})"/>` : ""}<rect x="${bx - 2.5}" y="${by - 10}" width="5" height="4" fill="#8da0c4"/><circle cx="${bx}" cy="${by}" r="${m.working ? 7.5 : 6.5}" fill="${h.fill}" opacity="${m.working ? 1 : 0.8}"/><circle cx="${bx - 2}" cy="${by - 2}" r="1.8" fill="#fff" opacity=".85"/>`;
    });
    tiles += `<button class="lan${h.working ? " lit" : ""}${picked === k ? " picked" : ""}" style="left:${x}px;top:${y}px"><span class="disc" style="--f:${h.fill};width:38px;height:38px">${icon(h.icon, 32)}</span><b>${h.title}</b>${h.working ? `<i class="sun"></i>` : ""}</button>`;
  };
  G_L.forEach((k, i) => place(k, 0, i));
  G_R.forEach((k, i) => place(k, 1, i));
  const defs = HEADS.map((h) => `<radialGradient id="bg-${h.key}"><stop offset="0" stop-color="${h.fill}" stop-opacity=".7"/><stop offset="1" stop-color="${h.fill}" stop-opacity="0"/></radialGradient>`).join("");
  let beads = "";
  for (let y = 262; y <= 690; y += 26) beads += `<circle cx="${f1(sx(y))}" cy="${y}" r="2.6" fill="#fff4cc" opacity=".9"/>`;
  return `<div class="field"><svg class="dust" width="${W}" height="${H}"><defs>${defs}</defs>
   <line x1="195" y1="168" x2="195" y2="200" stroke="#ffe49a" stroke-width="2.2" stroke-opacity=".8"/>
   <path d="${path}" fill="none" stroke="#ffe49a" stroke-width="7" stroke-opacity=".12" stroke-linejoin="round"/><path d="${path}" fill="none" stroke="#ffe49a" stroke-width="1.8" stroke-opacity=".85" stroke-linejoin="round"/>
   ${beads}${cords}${bulbs}</svg>
   <i class="g-glow"></i><div class="g-you">${photo(64)}</div>
   <div class="g-coo"><span class="disc live" style="--f:${COO.fill};width:40px;height:40px">${icon("flag", 32)}</span><div class="col"><b>COO</b><span>Maya Lin</span></div></div>
   ${tiles}</div>`;
}
const G_CSS = BASE_EXTRA + `
.g-glow{position:absolute;left:105px;top:92px;width:180px;height:150px;background:radial-gradient(closest-side,rgb(255 210 94 / .3),transparent)}
.g-you{position:absolute;left:163px;top:102px}
.g-coo{position:absolute;left:100px;top:198px;width:190px;height:52px;border-radius:26px;display:flex;align-items:center;gap:12px;padding:0 0 0 6px;background:rgb(255 241 210 / .12);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1.5px rgb(255 214 120 / .75),0 0 24px rgb(255 210 94 / .25)}
.g-coo b{font-size:17px}.g-coo span:not(.disc){font-size:13.5px;color:var(--mu)}.g-coo .col{line-height:1.1}
.lan{box-sizing:border-box;position:absolute;width:160px;height:60px;border-radius:22px;padding:0 10px;display:flex;align-items:center;gap:9px;background:linear-gradient(180deg,rgb(255 255 255 / .14),rgb(255 255 255 / .06));box-shadow:inset 0 1px 0 #fff3,0 0 0 1px rgb(255 255 255 / .14);backdrop-filter:blur(6px)}
.lan b{font-size:14px;line-height:1.15;font-weight:650;flex:1}
.lan.lit{background:linear-gradient(180deg,rgb(255 226 150 / .32),rgb(255 200 90 / .14));box-shadow:inset 0 1px 0 #fff6,0 0 0 1.5px rgb(255 226 150 / .8),0 0 26px rgb(255 210 94 / .3)}
.lan .sun{position:absolute;right:9px;top:8px;width:10px;height:10px}.lan.lit b{padding-right:8px}
.lan.picked{box-shadow:0 0 0 3px #fff,0 0 0 8px rgb(255 228 154 / .45),0 0 30px 6px rgb(255 210 94 / .5)}
.sun{display:block;width:12px;height:12px;border-radius:50%;background:#ffd25e;box-shadow:0 0 0 3px rgb(255 210 94 / .25),0 0 10px 2px rgb(255 210 94 / .6)}
`;
const teamB2 = (h: Head) => `<div class="bgrid">${h.team.map((m) => `<div class="bcard"><i class="cord"></i><span class="bulb" style="--c:${h.fill}">${ini(m.name)}</span><div class="col"><b>${firstName(m)}</b><span>${m.job}</span></div></div>`).join("")}</div>`;
const G_CSS2 = `.bgrid{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding-top:8px}.bcard{position:relative;display:flex;gap:10px;align-items:flex-start;padding:10px;min-height:76px;border-radius:18px;background:rgb(255 255 255 / .07);box-shadow:inset 0 1px 0 var(--edge)}
.cord{position:absolute;left:30px;top:-8px;width:1px;height:8px;background:rgb(216 228 255 / .5)}
.bulb{flex:none;width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px;color:#152643;background:radial-gradient(circle at 35% 30%,color-mix(in srgb,var(--c) 50%,#fff),var(--c));box-shadow:0 0 0 3px rgb(255 255 255 / .08),0 0 18px 3px color-mix(in srgb,var(--c) 50%,transparent)}
.bcard b{font-size:16px;font-weight:650}.bcard span:not(.bulb){font-size:13px;line-height:1.25;color:var(--tx2);margin-top:2px}`;

// ============================================================ B3: cloud islands (pixel clouds, stars above)
const U = 5;
function cloudPx(w: number, h: number, body: string, shade: string, hi: string) {
  const cw = Math.round(w / U), ch = Math.round(h / U);
  const inside = (x: number, y: number) => {
    const px = x + 0.5, py = y + 0.5;
    const r = ch * 0.3;
    // rounded base
    const by0 = ch * 0.32;
    let ok = false;
    if (py >= by0 && py <= ch) {
      const cx = Math.min(Math.max(px, r), cw - r), cy = Math.min(py, ch - r);
      ok = Math.hypot(px - cx, Math.max(0, py - cy)) <= r + 0.01 && px >= 0 && px <= cw;
      if (py <= ch - r) ok = px >= 0 && px <= cw && (px >= 0.5 || py > by0 + 1);
    }
    const puff = (cx: number, cy: number, rr: number) => Math.hypot(px - cx, py - cy) <= rr;
    return ok || puff(cw * 0.25, ch * 0.38, ch * 0.27) || puff(cw * 0.5, ch * 0.3, ch * 0.33) || puff(cw * 0.76, ch * 0.4, ch * 0.25);
  };
  const g: boolean[][] = Array.from({ length: ch }, (_, y) => Array.from({ length: cw }, (_, x) => inside(x, y)));
  let s = "";
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    if (!g[y][x]) continue;
    const up = y === 0 || !g[y - 1][x], dn = y === ch - 1 || !g[y + 1][x] || y >= ch - 1 || !g[y + 1]?.[x];
    const low = y >= ch - 2 || (y + 2 < ch && !g[y + 2][x]);
    const c = up ? hi : low ? shade : body;
    s += `<rect x="${x * U}" y="${y * U}" width="${U}" height="${U}" fill="${c}"/>`;
  }
  return `<svg class="cloud" width="${cw * U}" height="${ch * U}" viewBox="0 0 ${cw * U} ${ch * U}" shape-rendering="crispEdges" aria-hidden="true">${s}</svg>`;
}
const CL = { body: "#eaf1ff", shade: "#bccbec", hi: "#ffffff" };
const CLW = { body: "#fff0cb", shade: "#f1cf84", hi: "#fffaf0" };
const I_L = ["cto", "qa", "ai", "res"], I_R = ["design", "cfo", "cmo", "fb"];
const OFF_L = [0, 0, 0, 0], OFF_R = [40, 40, 40, 40];
function islands(picked: string | null) {
  let out = "", st = "";
  const place = (k: string, col: number, i: number) => {
    const h = H_(k), x = col ? 208 : 12, y = 274 + (col ? OFF_R[i] : OFF_L[i]) + i * 102;
    const pal = h.working ? CLW : CL;
    h.team.forEach((m, j) => {
      const n = h.team.length, cx = x + 85 + (j - (n - 1) / 2) * 30, cy = y + 9 + (j % 2) * 4;
      st += starSvg(cx, cy, m.working ? 6 : 4.6, h.fill, !!m.working);
    });
    out += `<button class="isle${picked === k ? " picked" : ""}" style="left:${x}px;top:${y}px">${cloudPx(170, 75, pal.body, pal.shade, pal.hi)}
      <span class="itx"><span class="disc" style="--f:${h.fill};width:36px;height:36px">${icon(h.icon, 32)}</span><b>${h.title}</b></span>${h.working ? `<i class="sun"></i>` : ""}</button>`;
  };
  I_L.forEach((k, i) => place(k, 0, i));
  I_R.forEach((k, i) => place(k, 1, i));
  return `<div class="field"><svg class="dust" width="${W}" height="${H}"><defs><radialGradient id="sunb"><stop offset="0" stop-color="#ffd25e" stop-opacity=".4"/><stop offset="1" stop-color="#ffd25e" stop-opacity="0"/></radialGradient></defs>
   <circle cx="195" cy="140" r="90" fill="url(#sunb)"/>
   <line x1="195" y1="206" x2="195" y2="690" stroke="#ffe49a" stroke-opacity=".3" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round"/></svg>
   <div class="i-you">${photo(64)}</div><div class="i-cl">${cloudPx(130, 32, CLW.body, CLW.shade, CLW.hi).replace('class="cloud"', 'class="cloud" style="display:block"')}</div>
   <div class="i-coo">${cloudPx(210, 70, CLW.body, CLW.shade, CLW.hi)}<span class="itx" style="left:34px;gap:10px"><span class="disc live" style="--f:${COO.fill};width:36px;height:36px">${icon("flag", 32)}</span><span class="col"><b>COO</b><span class="cs">Maya Lin</span></span></span></div>
   ${out}<svg class="dust" style="z-index:3;pointer-events:none" width="${W}" height="${H}">${st}</svg></div>`;
}
function starSvg(x: number, y: number, r: number, fill: string, live: boolean) {
  const p = `M0 ${-r} Q${r * 0.16} ${-r * 0.16} ${r} 0 Q${r * 0.16} ${r * 0.16} 0 ${r} Q${-r * 0.16} ${r * 0.16} ${-r} 0 Q${-r * 0.16} ${-r * 0.16} 0 ${-r}Z`;
  return `<g transform="translate(${f1(x)} ${f1(y)})">${live ? `<circle r="${r * 2.4}" fill="${fill}" opacity=".25"/>` : ""}<path d="${p}" fill="${fill}"/><circle r="${r * 0.26}" fill="#fff"/></g>`;
}
const I_CSS = BASE_EXTRA + `
.i-you{position:absolute;left:163px;top:100px;z-index:2}.i-cl{position:absolute;left:130px;top:138px}
.i-coo{position:absolute;left:90px;top:190px;width:210px;height:70px}
.isle{position:absolute;width:170px;height:95px;display:block}.isle .cloud{top:20px!important}.isle .cloud,.i-coo .cloud{position:absolute;left:0;top:0;filter:drop-shadow(0 8px 10px rgb(10 20 50 / .45))}
.itx{position:absolute;left:12px;right:10px;top:20px;bottom:0;display:flex;align-items:center;gap:8px;color:#1f2f52;padding-bottom:4px}
.isle .itx{top:46px;bottom:auto;height:40px;padding-bottom:0}.itx b{font-size:14px;line-height:1.15;font-weight:700}.cs{font-size:13.5px;color:#4a5a80}.i-coo .itx{top:24px;bottom:auto;height:40px;left:34px}.i-coo b{font-size:17px}
.isle .sun{position:absolute;right:12px;top:30px;background:#ff9f2e;box-shadow:0 0 0 3px rgb(255 159 46 / .3)}
.isle .itx{padding-right:8px}
.isle.picked .cloud{filter:drop-shadow(0 0 3px #fff) drop-shadow(0 0 12px rgb(255 228 154 / .9))}
.sun{display:block;width:12px;height:12px;border-radius:50%}
`;
const teamB3 = (h: Head) => `<div class="cgrid">${h.team.map((m) => `<div class="cc">${cloudPx(170, 80, CL.body, CL.shade, CL.hi)}<span class="cct"><span class="cs2" style="--c:${h.fill}">${ini(m.name)}</span><span class="col"><b>${firstName(m)}</b><span>${m.job}</span></span></span></div>`).join("")}</div>`;
const I_CSS2 = `.cgrid{display:grid;grid-template-columns:170px 170px;gap:10px 14px}.cc{position:relative;width:170px;height:80px}.cc .cloud{position:absolute;left:0;top:0;filter:drop-shadow(0 6px 8px rgb(10 20 50 / .4))}
.cct{position:absolute;left:14px;right:10px;top:30px;display:flex;gap:8px;align-items:flex-start;color:#1f2f52}.cct b{font-size:15px;font-weight:700}.cct span:not(.cs2){font-size:12.5px;line-height:1.2;color:#3d4d73;display:block}
.cs2{flex:none;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;background:var(--c);color:#152643;box-shadow:0 0 0 2px #fff}
.cct .col{margin-top:-1px}`;

// ------------------------------------------------------------ files
const mk = (seedName: number, field: (p: string | null) => string, css: string, team: (h: Head) => string, tapped: boolean) =>
  page(`${sky(seedName)}${field(tapped ? "cto" : null)}${header}${tapped ? sheet(cto, team(cto)) + FADE : dock}`, css);
const files: Record<string, string> = {
  "B1-page": mk(41, tower, T_CSS + T_CSS2, teamB1, false),
  "B1-tapped": mk(41, tower, T_CSS + T_CSS2, teamB1, true),
  "B2-page": mk(42, garland, G_CSS + G_CSS2, teamB2, false),
  "B2-tapped": mk(42, garland, G_CSS + G_CSS2, teamB2, true),
  "B3-page": mk(43, islands, I_CSS + I_CSS2, teamB3, false),
  "B3-tapped": mk(43, islands, I_CSS + I_CSS2, teamB3, true),
};
const browser = await chromium.launch({ args: ["--no-sandbox"] });
for (const [name, html] of Object.entries(files)) {
  const file = resolve(OUT, name + ".html");
  writeFileSync(file, html);
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  await p.goto("file://" + file);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForLoadState("networkidle");
  const rep = await p.evaluate(() => {
    const out: string[] = [];
    const els = [...document.querySelectorAll(".field .win,.field .lan,.field .isle,.field .g-coo,.field .pent,.field .i-coo")].map((e) => ({ e, r: e.getBoundingClientRect() }));
    for (let i = 0; i < els.length; i++) {
      const a = els[i].r;
      if (a.left < 4 || a.right > innerWidth - 4) out.push("edge " + els[i].e.textContent?.trim().slice(0, 14));
      if (a.height < 44) out.push("small " + els[i].e.textContent?.trim().slice(0, 14));
      for (let j = i + 1; j < els.length; j++) { const b = els[j].r; if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) out.push(`overlap ${els[i].e.textContent?.trim().slice(0, 12)} / ${els[j].e.textContent?.trim().slice(0, 12)}`); }
    }
    return out;
  });
  console.log(name, JSON.stringify(rep));
  await p.screenshot({ path: resolve(OUT, name + ".png") });
  await ctx.close();
}
await browser.close();
