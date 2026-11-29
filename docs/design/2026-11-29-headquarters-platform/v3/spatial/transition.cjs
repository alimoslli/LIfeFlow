// The in-between frame: from the hall, through the CMO's door, into the map of the company.
// Built on the rendered front door (so the hall is exactly the one above) and the management map's arches.
const path = require('path');
const { O, face, top, page, HEADS } = require('./common.cjs');
const M = require('./management.cjs');

const FRONT = 'file://' + path.join(__dirname, '_hall-pushed.jpg'); // made by build.cjs from the front door: scaled toward the CMO door, blurred, darkened
const cmoIndex = HEADS.findIndex((h) => h.key === 'cmo');
const cmoX = M.centers[cmoIndex];

const extra =
  M.extra +
  `
.hallshot{position:absolute;inset:0;width:1440px;height:900px}
.vignette{position:absolute;inset:0;background:radial-gradient(60% 70% at 66% 52%, rgba(12,16,14,0) 30%, rgba(12,16,14,.78) 100%)}
.ghost{position:absolute;inset:0;transform-origin:${cmoX}px 520px;transform:translateX(250px) scale(1.42);opacity:.2}
.ghost .arch.sel{visibility:hidden}
.ghost .head span,.ghost .mem span,.ghost .head em,.ghost .head b,.ghost .mem b{visibility:hidden}
.ghost .arch{box-shadow:inset 0 0 0 1.5px rgba(241,235,223,.5)}
.ghost .wire{background:rgba(241,235,223,.5)}
.turning{position:absolute;left:${cmoX + 250 - 170}px;top:118px;width:340px;height:700px}
.turning .d{width:100%;height:100%;border-radius:170px 170px 14px 14px;overflow:hidden;transform:skewY(3deg) scaleX(.94);transform-origin:100% 50%;
  box-shadow:0 0 0 7px #3a2a1b, 0 0 0 9px var(--sun), 0 0 120px 30px rgba(245,165,36,.25), 0 60px 140px rgba(0,0,0,.6);position:relative}
.turning img{width:100%;height:100%;object-fit:cover;object-position:68% 50%}
.turning .shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(17,22,18,.0) 0%,rgba(17,22,18,.15) 40%,rgba(17,22,18,.82) 78%,#111612 100%)}
.turning .who{position:absolute;left:0;right:0;bottom:46px;display:flex;flex-direction:column;align-items:center;text-align:center}
.turning .who .face{box-shadow:0 0 0 4px #111612, 0 0 0 6px var(--text)}
.turning .who b{margin-top:14px;font-family:Fraunces,Georgia,serif;font-weight:600;font-size:28px;line-height:1.1}
.turning .who span{margin-top:4px;font-size:14px;color:var(--muted)}
.going{position:absolute;left:50%;bottom:34px;transform:translateX(-50%);display:flex;align-items:center;gap:12px;height:40px;padding:0 18px;border-radius:999px;
  background:rgba(14,17,15,.86);font-size:13.5px;color:var(--text);box-shadow:inset 0 0 0 1px rgba(241,235,223,.1)}
.going .trail{display:flex;gap:4px}
.going .trail i{width:18px;height:2px;border-radius:2px;background:rgba(241,235,223,.25)}
.going .trail i.on{background:var(--text)}
.note{position:absolute;left:40px;bottom:30px;max-width:360px;font-size:12px;line-height:1.5;color:var(--faint)}
.note b{color:var(--muted);font-weight:500}
`;

const right = `<span class="sample">Sample data</span><span>Sunday, 11:42 PM</span>${face('penthouse', 32)}<span><b>You</b>, in since 9:38</span>`;

const body = `
<img class="hallshot" src="${FRONT}" alt="">
<div class="vignette"></div>
<div class="ghost">${HEADS.map(M.arch).join('')}</div>
<div class="turning"><div class="d">
  <img src="${O}marketing-working.webp" alt="">
  <div class="shade"></div>
  <div class="who">${face('cmo', 76)}<b>Chloe Dubois</b><span>CMO and her team of 4</span></div>
</div></div>
${top('management', right)}
<div class="going"><span class="trail"><i class="on"></i><i class="on"></i><i></i></span>Into the CMO’s room</div>
<div class="note"><b>In-between frame, 0.4 s into 0.8 s.</b> The hall pushes in toward the door you picked and blurs; the door turns to face you; its arch settles into its place on the map, with the rest of the company drawing in around it.</div>
`;

module.exports = { html: page('Headquarters: walking in', body, extra) };
