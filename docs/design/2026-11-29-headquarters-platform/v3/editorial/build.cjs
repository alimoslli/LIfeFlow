// LifeFlow Headquarters, direction "Editorial calm". Pictures only: writes the HTML here and renders PNGs.
// Run: node docs/design/2026-11-29-headquarters-platform/v3/editorial/build.cjs
const fs = require('fs');
const path = require('path');
const { chromium } = require('/workspace/LIfeFlow/node_modules/playwright');
const F = require('./faces.cjs');

const DIR = __dirname;
const O = 'file:///workspace/LIfeFlow/public/hq/office/';
const FONTS = 'file:///workspace/LIfeFlow/docs/design/2026-11-29-headquarters-platform/fonts/';
const MARK = 'file:///workspace/LIfeFlow/public/brand/lifeflow-mark-transparent-512.png';

// ---------- shared look ----------
const css = `
@font-face{font-family:Fraunces;src:url(${FONTS}fraunces-latin-600-normal.woff2) format('woff2');font-weight:600}
@font-face{font-family:Geist;src:url(${FONTS}geist-latin.woff2) format('woff2');font-weight:100 900}
:root{
  --bg:#12130f;          /* warm ink, a green-black taken from the art's shadows */
  --raise:#1a1b16;       /* the one raised surface */
  --text:#eee7d9;        /* paper */
  --muted:#a59d8e;
  --faint:#6f695e;
  --line:rgba(238,231,217,.09);
  --gold:#f2a93b;        /* the one accent: only for what needs you */
  --gold-ink:#1b1408;
}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1440px;height:900px;overflow:hidden}
body{background:var(--bg);color:var(--text);font-family:Geist,system-ui,sans-serif;font-size:15px;line-height:1.5;-webkit-font-smoothing:antialiased;font-feature-settings:"ss01","tnum" 0}
.serif{font-family:Fraunces,Georgia,serif;font-weight:600;letter-spacing:-.01em}
.muted{color:var(--muted)} .faint{color:var(--faint)}
img{display:block}
.photo{background-repeat:no-repeat;border-radius:3px;position:relative;overflow:hidden}
.photo::after{content:"";position:absolute;inset:0;box-shadow:inset 0 0 0 1px rgba(255,240,215,.06);border-radius:inherit;pointer-events:none}

/* top bar */
.top{position:absolute;left:56px;right:56px;top:0;height:76px;display:flex;align-items:center}
.brand{display:flex;align-items:center;gap:12px}
.brand img{width:30px;height:30px;image-rendering:pixelated}
.brand span{font-size:19px}
.nav{display:flex;gap:30px;margin-left:64px;font-size:15px}
.nav a{color:var(--muted);text-decoration:none;position:relative;padding:4px 0}
.nav a.on{color:var(--text)}
.nav a.on::after{content:"";position:absolute;left:0;right:0;bottom:-6px;height:2px;background:var(--text);border-radius:2px}
.when{margin-left:auto;display:flex;gap:22px;font-size:13px;color:var(--muted)}
.when .sample{color:var(--faint)}

.bar{height:2px;background:var(--line);margin-top:14px;border-radius:2px}
.bar i{display:block;height:2px;background:var(--text);border-radius:2px}
.btn{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 18px;border-radius:999px;font:500 14px Geist;border:0;cursor:pointer;white-space:nowrap}
.btn.gold{background:var(--gold);color:var(--gold-ink);font-weight:600}
.btn.paper{background:var(--text);color:#16140f;font-weight:600}
.btn.quiet{background:transparent;color:var(--text);padding:0 6px}
.btn.quiet.dim{color:var(--muted)}
.play{width:0;height:0;border-left:8px solid currentColor;border-top:5px solid transparent;border-bottom:5px solid transparent}
`;

// portrait of a person: a crop of their room picture, or initials on a tint
const TINTS = { walnut: '#4a3526', moss: '#2c4233', slate: '#2b3646', clay: '#5a3b30', olive: '#3d4128' };
function face(key, d, fill = 0.82, extra = '') {
  const f = F[key];
  const s = (fill * d) / f.hh;
  return `<div class="photo" style="width:${d}px;height:${d}px;border-radius:50%;flex:none;background-image:url(${f.src});background-size:${f.w * s}px ${f.h * s}px;background-position:${-(f.cx * s - d / 2)}px ${-(f.cy * s - d / 2)}px;${extra}"></div>`;
}
function initials(name, d, tint, extra = '') {
  const i = name.split(' ').map((w) => w[0]).join('');
  return `<div style="width:${d}px;height:${d}px;border-radius:50%;flex:none;background:${TINTS[tint]};display:grid;place-items:center;color:rgba(238,231,217,.92);font:600 ${Math.round(d * 0.36)}px/1 Fraunces;letter-spacing:.01em;${extra}">${i}</div>`;
}
function avatar(p, d, extra = '') {
  return p.photo ? face(p.photo, d, 0.82, extra) : initials(p.name, d, p.tint, extra);
}
// a framed crop of any picture: region (x, y, w) of the source scaled into a box
function crop(src, sw, sh, x, y, w, bw, bh, extra = '') {
  const s = bw / w;
  return `<div class="photo" style="width:${bw}px;height:${bh}px;background-image:url(${src});background-size:${sw * s}px ${sh * s}px;background-position:${-x * s}px ${-y * s}px;${extra}"></div>`;
}

function topbar(on) {
  return `<header class="top">
    <div class="brand"><img src="${MARK}" alt=""><span class="serif">Headquarters</span></div>
    <nav class="nav"><a class="${on === 'building' ? 'on' : ''}">Building</a><a class="${on === 'management' ? 'on' : ''}">Management</a></nav>
    <div class="when"><span>Sunday 29 November, 9:41 PM</span><span class="sample">Sample data</span></div>
  </header>`;
}

function page(title, body, extraCss = '') {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><style>${css}${extraCss}</style></head><body>${body}</body></html>`;
}

// ---------- the roster ----------
const P = {
  you: { name: 'You', title: 'Owner and CEO', photo: 'ceo' },
  maya: { name: 'Maya Lin', title: 'Chief Operating Officer', short: 'COO', tint: 'walnut' },
};
const HEADS = [
  { name: 'Victor Hale', title: 'Chief Financial Officer', short: 'CFO', photo: 'victor', team: [['Ruth Kim', 'olive']] },
  { name: 'Owen Park', title: 'Chief Product Officer', short: 'CPO', tint: 'slate', team: [['Nina Brooks', null, 'nina'], ['Ethan Ross', 'clay']] },
  { name: 'Priya Shah', title: 'Chief Technology Officer', short: 'CTO', tint: 'clay', team: [['Sam Ortiz', null, 'sam'], ['Leo Chen', 'moss'], ['Ava Kim', 'slate', null, 1], ['Ben Carter', 'walnut']] },
  { name: 'Grace Moreno', title: 'Quality and Security Manager', short: 'Quality', tint: 'moss', team: [['Tara Nguyen', 'clay'], ['Daniel Ross', null, 'daniel'], ['Hannah Wolfe', 'olive', null, 1]] },
  { name: 'Kenji Mori', title: 'Chief AI Officer', short: 'Chief AI Officer', tint: 'olive', team: [['Sofia Alvarez', null, 'sofia'], ['Ezra Lane', 'slate', null, 1], ['Mina Patel', 'walnut', null, 1]] },
  { name: 'Chloe Dubois', title: 'Chief Marketing Officer', short: 'CMO', photo: 'chloe', sel: 1, team: [['Marcus Hill', 'slate'], ['Zoe Adams', 'moss'], ['Jade Morgan', 'clay', null, 1], ['Liam Foster', 'olive']] },
  { name: 'Rosa Delgado', title: 'Customer Feedback Manager', short: 'Feedback', photo: 'rosa', team: [['Noah Price', 'walnut', null, 1]] },
  { name: 'Aaron Blake', title: 'Head of Research', short: 'Research', tint: 'walnut', off: 1, team: [] },
];

// =====================================================================
// 1. FRONT DOOR: the building, with the meeting room in the middle
// =====================================================================
const LOUNGE = O + 'lounge.webp';
// meeting-room photograph: lounge region x 40..920 (880 wide), y 70.. ; box 640 x 196
const L = { x: 40, y: 108, w: 880, bw: 640, bh: 150 };
const ls = L.bw / L.w;
// the arched door to Management in that photo (source px: x 432..558, top 140, floor 362)
const door = { x: (432 - L.x) * ls, y: (140 - L.y) * ls, w: 126 * ls, h: (362 - 140) * ls };

const frontCss = `
.cols{position:absolute;top:76px;left:56px;right:56px;bottom:0;display:grid;grid-template-columns:288px 640px 288px;column-gap:56px}
/* left: you */
.you .cap{font-size:13px;color:var(--muted);margin-top:12px}
.you h1{font-size:40px;line-height:1.08;margin-top:34px}
.you p{margin-top:16px;color:var(--muted);font-size:15px;line-height:1.6}
.you p b{color:var(--text);font-weight:500}
.you .since{margin-top:34px;padding-top:18px;border-top:1px solid var(--line);font-size:13px;color:var(--faint)}

/* middle: the meeting room */
.room{display:flex;flex-direction:column;min-height:0;padding-bottom:20px}
.room-head{display:flex;align-items:baseline;justify-content:space-between;margin-bottom:14px}
.room-head h2{font-size:26px}
.room-head .here{font-size:13px;color:var(--muted)}
.frame{position:relative;overflow:hidden;border-radius:3px}
.door{position:absolute;border:1.5px solid rgba(242,232,210,.85);border-bottom:0;border-radius:999px 999px 0 0}
.door-label{position:absolute;font-size:13px;font-weight:500;color:var(--text);display:flex;align-items:center;gap:6px;padding:5px 10px 5px 0;text-shadow:0 1px 10px rgba(0,0,0,1),0 0 3px rgba(0,0,0,.8)}
.door-scrim{position:absolute;background:radial-gradient(closest-side,rgba(12,12,9,.72),rgba(12,12,9,0));pointer-events:none}
.door-label i{font-style:normal;opacity:.8}
.feed{margin-top:20px;display:flex;flex-direction:column;gap:14px;flex:1;min-height:0;overflow:hidden;position:relative}
.msg{display:grid;grid-template-columns:112px 1fr;column-gap:16px}
.who{font-size:13px;font-weight:600;color:var(--text);line-height:1.35;padding-top:3px}
.who small{display:block;font-weight:400;color:var(--faint);font-size:12px;margin-top:2px}
.say{font-size:16px;line-height:1.5}
.say.lede{font-family:Fraunces;font-weight:600;font-size:25px;line-height:1.22;letter-spacing:-.012em}
.msg.me .who{color:var(--muted)}
.msg.me .say{color:var(--muted)}
.ask{margin-top:12px;display:grid;grid-template-columns:72px 1fr;column-gap:18px;padding:16px 18px 16px 16px;background:var(--raise);border-radius:4px;box-shadow:inset 2px 0 0 var(--gold)}
.ask .tag{font-size:13px;color:var(--gold);font-weight:500}
.ask h3{font-size:20px;line-height:1.25;margin-top:4px}
.ask .meta{font-size:13px;color:var(--muted);margin-top:6px}
.ask .acts{display:flex;gap:8px;margin-top:14px;align-items:center}
.poster{position:relative}
.poster .len{position:absolute;right:6px;bottom:6px;font-size:11px;color:#fff;background:rgba(0,0,0,.55);padding:1px 6px;border-radius:3px}
.typing{font-size:13px;color:var(--faint);padding-left:128px;margin-top:10px}
.compose{display:grid;grid-template-columns:1fr auto;align-items:center;gap:10px 12px;border-top:1px solid var(--line);padding-top:14px;margin-top:12px}
.compose .field{font-size:16px;color:var(--faint)}
.compose .private{grid-column:1 / -1;font-size:13px;color:var(--faint)}
.compose .private span{color:var(--muted)}

/* right: secondary, quieter */
.side{padding-top:6px}
.side section + section{margin-top:40px}
.side h4{font-size:19px}
.side .sub{font-size:13px;color:var(--muted);margin-top:2px}
.work{margin-top:16px;display:flex;flex-direction:column;gap:14px}
.work div{font-size:14.5px;line-height:1.35}
.work small{display:block;font-size:12.5px;color:var(--faint);margin-top:2px}
.big{display:flex;align-items:baseline;gap:8px;margin-top:12px}
.big b{font:600 46px/1 Fraunces;letter-spacing:-.02em}
.big span{font-size:13px;color:var(--muted)}
.vids{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:16px}
.vids .t{font-size:13px;margin-top:8px;line-height:1.3}
.vids .s{font-size:12px;color:var(--faint)}
.vids .s.gold{color:var(--gold)}
`;

function frontDoor() {
  const left = `<div class="you">
    ${crop(O + 'penthouse.webp', 1440, 960, 446, 112, 548, 288, 352)}
    <div class="cap">Your office. You came in at 9:38 PM.</div>
    <h1 class="serif">Good evening, Ali.</h1>
    <p>Since 6 PM: <b>two fixes merged</b>, one video finished rendering, and training ran <b>1,240 steps</b>. Nothing broke.</p>
    <p style="margin-top:12px;color:var(--text)">One thing needs you: a video, in the room.</p>
    <div class="since">20 of 27 people at work. 7 are off until morning.</div>
  </div>`;

  const doorEl = `<div class="door" style="left:${door.x}px;top:${door.y}px;width:${door.w}px;height:${door.h}px"></div>
    <div class="door-scrim" style="left:${door.x + door.w - 20}px;top:${door.y + door.h * 0.36 - 22}px;width:170px;height:72px"></div><div class="door-label" style="left:${door.x + door.w + 12}px;top:${door.y + door.h * 0.36}px">Management <i>&rarr;</i></div>`;

  const room = `<div class="room">
    <div class="room-head"><h2 class="serif">The meeting room</h2><span class="here">COO, CFO, CTO, Chief AI Officer, CMO and you</span></div>
    <div class="frame">${crop(LOUNGE, 960, 640, L.x, L.y, L.w, L.bw, L.bh)}${doorEl}</div>
    <div class="feed">
      <div class="msg"><div class="who">COO<small>9:12 PM</small></div><div class="say lede">Nothing ships today. One video waits for your yes.</div></div>
      <div class="msg"><div class="who">CTO<small>9:20 PM</small></div><div class="say">The sync retry fix is in review.</div></div>
      <div class="msg"><div class="who">Chief AI Officer<small>9:31 PM</small></div><div class="say">Training run #14 is at 4,180 of 10,000 steps.</div></div>
      <div class="msg"><div class="who">CMO<small>9:36 PM</small></div><div class="say">&lsquo;Study with me&rsquo; is rendered. Posting waits for your yes.
        <div class="ask">
          <div class="poster">${crop(O + 'marketing-working.webp', 960, 640, 540, 190, 260, 72, 128)}<span class="len">0:42</span></div>
          <div>
            <div class="tag">Needs your yes</div>
            <h3 class="serif">Post &lsquo;Study with me&rsquo; to TikTok and Instagram</h3>
            <div class="meta">42 seconds. Free to post, and it can be taken down.</div>
            <div class="acts"><span class="btn gold">Yes, post it</span><span class="btn quiet">Send changes</span><span class="btn quiet dim"><i class="play"></i>Watch</span></div>
          </div>
        </div></div></div>
      <div class="msg me"><div class="who">You<small>9:39 PM</small></div><div class="say">CTO, tell me when the sync fix lands.</div></div>
    </div>
    <div class="typing">CTO is writing&hellip;</div>
    <div class="compose"><div class="field">Write to the room</div><span class="btn paper">Send</span>
      <div class="private">Talk to one person instead: <span>COO, CFO, CTO, CMO, and 5 more</span></div></div>
  </div>`;

  const side = `<div class="side">
    <section><h4 class="serif">At work</h4><div class="sub">3 pieces moving tonight</div>
      <div class="work">
        <div>Sync retry fix<small>CTO&rsquo;s team, in review</small></div>
        <div>Campus partner list<small>CMO&rsquo;s team, 12 of 30 schools</small></div>
        <div>Refund wording check<small>Quality, waiting on Feedback</small></div>
      </div></section>
    <section><h4 class="serif">Training</h4><div class="sub">Run #14, about 3 hours left</div>
      <div class="big"><b>4,180</b><span>of 10,000 steps</span></div>
      <div class="bar"><i style="width:41.8%"></i></div>
      <div class="sub" style="margin-top:10px;color:var(--faint)">18 of 60 credits this month</div></section>
    <section><h4 class="serif">Latest videos</h4>
      <div class="vids">
        <div>${crop(O + 'marketing-working.webp', 960, 640, 520, 170, 290, 84, 132)}<div class="t">Study with me</div><div class="s gold">Waits for you</div></div>
        <div>${crop(O + 'marketing-asleep.webp', 960, 640, 90, 200, 280, 84, 132)}<div class="t">Night routine</div><div class="s">Posted Thu</div></div>
        <div>${crop(O + 'designer-working.webp', 960, 640, 640, 200, 240, 84, 132)}<div class="t">Canvas in 10 s</div><div class="s">Draft</div></div>
      </div></section>
  </div>`;

  return page('HQ front door', topbar('building') + `<main class="cols">${left}${room}${side}</main>`, frontCss);
}

// =====================================================================
// 2. MANAGEMENT: the company as a family tree, one person open
// =====================================================================
const mgmtCss = `
.head{position:absolute;left:56px;top:96px;right:56px;display:flex;align-items:flex-end;gap:48px}
.head h1{font-size:46px;line-height:1}
.head .sub{font-size:14px;color:var(--muted);margin-bottom:5px}
.places{margin-left:auto;display:flex;gap:28px;font-size:15px;margin-bottom:5px}
.places a{color:var(--muted);position:relative}
.places a.on{color:var(--text)}
.places a.on::after{content:"";position:absolute;left:0;right:0;bottom:-8px;height:2px;background:var(--text);border-radius:2px}
.places b{font-weight:600;color:var(--gold);margin-left:5px}
.places em{font-style:normal;color:var(--faint);margin-left:5px}
.tree{position:absolute;left:56px;top:190px;width:944px;height:680px}
.tree svg{position:absolute;inset:0}
.node{position:absolute;display:flex;align-items:center;gap:14px}
.node .n{font-size:16px;font-weight:500;line-height:1.25;white-space:nowrap}
.node .r{font-size:13px;color:var(--muted);white-space:nowrap}
.node .g{font-size:12.5px;color:var(--gold)}
.node.off{opacity:.42}
.band{position:absolute;left:62px;width:852px;background:var(--raise);border-radius:4px}
.mem{position:absolute;display:flex;align-items:center;gap:9px;font-size:13.5px;letter-spacing:-.005em;white-space:nowrap}
.mem.off{opacity:.42}
.legend{position:absolute;left:56px;bottom:26px;font-size:12.5px;color:var(--faint)}
.panel{position:absolute;right:56px;top:190px;width:372px}
.panel h2{font-size:38px;line-height:1.05;margin-top:22px}
.panel .t{font-size:15px;color:var(--muted);margin-top:6px}
.facts{margin-top:22px;display:grid;grid-template-columns:96px 1fr;row-gap:13px;column-gap:16px;font-size:14.5px;line-height:1.4}
.facts dt{color:var(--faint);font-size:13px;padding-top:1px}
.facts dd .bar{margin-top:8px}
.facts .gold{color:var(--gold)}
.panel .acts{display:flex;gap:10px;margin-top:26px;align-items:center}
.panel .contract{margin-left:auto;font-size:13px;color:var(--muted)}
`;

function management() {
  // geometry (inside .tree)
  const AV = 48, HEADAV = 44, MEM = 30;
  const you = { x: 0, y: 0 };
  const coo = { x: 34, y: 74 };
  const rowsTop = 150, rowH = 62, headX = 86, memX = 392, memW = 136;
  const spineX = coo.x + AV / 2;
  let svg = '', nodes = '', bands = '';
  const line = (x1, y1, x2, y2, o = 0.16) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="rgba(238,231,217,${o})" stroke-width="1"/>`;
  // You -> COO
  svg += line(you.x + AV / 2, you.y + AV, you.x + AV / 2, coo.y + AV / 2) + line(you.x + AV / 2, coo.y + AV / 2, coo.x, coo.y + AV / 2);
  nodes += `<div class="node" style="left:${you.x}px;top:${you.y}px">${face('ceo', AV)}<div><div class="n">You</div><div class="r">Owner and CEO</div></div></div>`;
  nodes += `<div class="node" style="left:${coo.x}px;top:${coo.y}px">${initials('Maya Lin', AV, 'walnut')}<div><div class="n">Maya Lin</div><div class="r">Chief Operating Officer, runs the room</div></div></div>`;
  const lastY = rowsTop + (HEADS.length - 1) * rowH + HEADAV / 2;
  svg += line(spineX, coo.y + AV, spineX, lastY);
  HEADS.forEach((h, i) => {
    const y = rowsTop + i * rowH;
    const cy = y + HEADAV / 2;
    svg += line(spineX, cy, headX, cy);
    if (h.sel) bands += `<div class="band" style="top:${y - 9}px;height:${HEADAV + 18}px"></div>`;
    nodes += `<div class="node${h.off ? ' off' : ''}" style="left:${headX}px;top:${y}px">${avatar(h, HEADAV)}<div><div class="n">${h.name}</div>${h.sel ? `<div class="g">1 waits for your yes</div>` : `<div class="r">${h.title}</div>`}</div></div>`;
    if (h.team.length) {
      svg += line(memX - 30, cy, memX - 10, cy, 0.12);
      h.team.forEach((m, j) => {
        const [name, tint, photo, off] = m;
        const p = { name, tint, photo };
        nodes += `<div class="mem${off ? ' off' : ''}" style="left:${memX + j * memW}px;top:${cy - MEM / 2}px">${avatar(p, MEM)}${name}</div>`;
      });
    } else {
      nodes += `<div class="mem" style="left:${memX}px;top:${cy - 10}px;color:var(--faint);font-size:13px">Off until 8 AM</div>`;
    }
  });

  const head = `<div class="head"><h1 class="serif">The company</h1><div class="sub">27 people. 20 at work, 7 off shift.</div>
    <nav class="places"><a class="on">People</a><a>Approvals<b>1</b></a><a>Work<em>7</em></a><a>Training</a><a>Videos</a></nav></div>`;

  const tree = `<div class="tree">${bands}<svg width="944" height="680">${svg}</svg>${nodes}</div>
    <div class="legend">Faded: off shift right now.</div>`;

  const panel = `<aside class="panel">
    ${crop(O + 'marketing-working.webp', 960, 640, 470, 150, 420, 372, 236, 'border-radius:4px')}
    <h2 class="serif">Chloe Dubois</h2>
    <div class="t">Chief Marketing Officer</div>
    <dl class="facts">
      <dt>Reports to</dt><dd>Maya Lin, COO</dd>
      <dt>Shift</dt><dd>8 AM to 11 PM. At work now.</dd>
      <dt>Budget</dt><dd>11 of 20 credits this month<div class="bar"><i style="width:55%"></i></div></dd>
      <dt>Team</dt><dd>Marcus Hill, Zoe Adams, Jade Morgan, Liam Foster</dd>
      <dt>Now</dt><dd><span class="gold">&lsquo;Study with me&rsquo; waits for your yes.</span></dd>
    </dl>
    <div class="acts"><span class="btn paper">Talk to Chloe</span><span class="btn quiet">Pause</span><span class="contract">Her contract</span></div>
  </aside>`;

  return page('HQ management', topbar('management') + head + tree + panel, mgmtCss);
}

// =====================================================================
// 3. TRANSITION: walking through the meeting-room door into Management
// =====================================================================
function transition() {
  // the lounge, scaled so the door arch fills the middle of the screen; Management shows through the glass
  const S = 3.4; // scale of the 960x640 lounge
  const archCx = 495, archTop = 140, archBot = 362, archW = 126;
  const left = 720 - archCx * S, top = 132 - archTop * S;
  const aw = archW * S, ah = 900 - 132 + 4;
  const ax = 720 - aw / 2, ay = 132;
  const tcss = `
  .scene{position:absolute;inset:0;overflow:hidden}
  .lounge{position:absolute;left:${left}px;top:${top}px;width:${960 * S}px;height:${640 * S}px;background:url(${LOUNGE}) 0 0/100% 100%;filter:blur(2.5px) brightness(.62) saturate(.9)}
  .vig{position:absolute;inset:0;background:radial-gradient(ellipse 60% 70% at 50% 55%,transparent 40%,rgba(10,10,8,.75) 100%)}
  .arch{position:absolute;left:${ax}px;top:${ay}px;width:${aw}px;height:${ah}px;border-radius:${aw / 2}px ${aw / 2}px 0 0;overflow:hidden;box-shadow:0 0 0 2px rgba(242,232,210,.75),0 30px 90px rgba(0,0,0,.6)}
  .arch img{position:absolute;width:${1440 * 0.7}px;height:${824 * 0.7}px;left:${-56 * 0.7 + 26}px;top:96px}
  .arch .inside{position:absolute;inset:0;background:var(--bg)}
  .edge{position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 36px 10px rgba(8,8,6,.85)}
  .light{position:absolute;inset:0;background:linear-gradient(180deg,rgba(255,236,200,.10),transparent 30%)}
  .fade-top{position:absolute;left:0;right:0;top:0;height:150px;background:linear-gradient(180deg,var(--bg) 30%,rgba(18,19,15,0))}
  .crumb{position:absolute;left:56px;bottom:40px;max-width:420px}
  .crumb .k{font-size:13px;color:var(--muted)}
  .crumb h2{font-size:30px;line-height:1.15;margin-top:6px}
  .note{position:absolute;right:56px;bottom:40px;width:330px;font-size:13px;color:var(--faint);line-height:1.55;text-align:right}
  .nav a.mid{color:var(--text);opacity:.6}
  `;
  const body = `<div class="scene"><div class="lounge"></div><div class="vig"></div>
    <div class="arch"><div class="inside"></div><img src="file://${DIR}/_management-inner.png" alt=""><div class="light"></div><div class="edge"></div></div></div>
    <div class="fade-top"></div>
    ${topbar('none').replace('<a class="">Management</a>', '<a class="mid">Management</a>')}
    <div class="crumb"><div class="k">Leaving the meeting room</div><h2 class="serif">Through the door to Management</h2></div>
    <div class="note">In between, 300 of 600 ms. The camera walks into the room&rsquo;s arched door; the company is already waiting on the other side. Back returns through the same door.</div>`;
  return page('HQ transition', body, tcss);
}

// ---------- render ----------
(async () => {
  const pages = [
    ['management', management()],
    ['front-door', frontDoor()],
    ['transition', transition()],
  ];
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  for (const [name, html] of pages) {
    const file = path.join(DIR, name + '.html');
    fs.writeFileSync(file, html);
    const p = await ctx.newPage();
    await p.goto('file://' + file);
    await p.evaluate(() => document.fonts.ready);
    await p.evaluate(() => Promise.all([...document.images].map((i) => (i.complete ? 0 : new Promise((r) => (i.onload = i.onerror = r))))));
    await p.waitForTimeout(500);
    await p.screenshot({ path: path.join(DIR, name + '.png') });
    if (name === 'management') await p.screenshot({ path: path.join(DIR, '_management-inner.png'), clip: { x: 0, y: 76, width: 1440, height: 824 } });
    await p.close();
  }
  await b.close();
  console.log('done');
})();
