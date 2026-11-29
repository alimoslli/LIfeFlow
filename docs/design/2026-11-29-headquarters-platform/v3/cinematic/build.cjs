// Cinematic HQ: writes front-door.html, management.html, transition.html and renders PNGs.
// Run: node build.cjs   (from any folder; uses the repo's playwright)
const fs = require("fs");
const path = require("path");
const { chromium } = require("/workspace/LIfeFlow/node_modules/playwright");

const OUT = __dirname;
const ART = "file:///workspace/LIfeFlow/public/hq/office/";
const FONTS = "file:///workspace/LIfeFlow/docs/design/2026-11-29-headquarters-platform/fonts/";
const MARK = "file:///workspace/LIfeFlow/public/brand/lifeflow-mark-transparent-512.png";

// Face crops in the rendered art: [imgW, imgH, faceX, faceY, box]
const FACES = {
  ali: ["penthouse", 1440, 960, 712, 335, 280],
  victor: ["assistant-working", 960, 640, 612, 180, 180],
  sam: ["developer-working", 960, 640, 578, 288, 118],
  nina: ["designer-working", 960, 640, 592, 268, 105],
  chloe: ["marketing-working", 960, 640, 650, 262, 100],
  mina: ["ailab-working", 960, 640, 630, 272, 140],
  daniel: ["qa-working", 960, 640, 662, 284, 105],
  rosa: ["support-working", 960, 640, 684, 252, 105],
};
const TINTS = ["#2f4038", "#433629", "#33404c", "#463440", "#3d4230", "#2c3d45"];

function avatar(who, size, extra = "") {
  const f = FACES[who.photo];
  if (f) {
    const [file, w, h, cx, cy, s] = f;
    const k = size / s;
    return `<span class="av ${extra}" style="width:${size}px;height:${size}px;background:url(${ART}${file}.webp) ${(-(cx - s / 2) * k).toFixed(1)}px ${(-(cy - s / 2) * k).toFixed(1)}px/${(w * k).toFixed(1)}px ${(h * k).toFixed(1)}px no-repeat"></span>`;
  }
  const initials = who.name
    .split(" ")
    .map((p) => p[0])
    .join("");
  const tint = TINTS[who.name.length % TINTS.length];
  return `<span class="av init ${extra}" style="width:${size}px;height:${size}px;background:${tint};font-size:${Math.round(size * 0.36)}px">${initials}</span>`;
}

const BASE_CSS = `
@font-face{font-family:Fraunces;src:url(${FONTS}fraunces-latin-600-normal.woff2) format("woff2");font-weight:600}
@font-face{font-family:Geist;src:url(${FONTS}geist-latin.woff2) format("woff2");font-weight:100 900}
:root{
  --ink:#0b120f; --ink2:#121a16;
  --text:#f3eee5; --muted:rgba(243,238,229,.64); --faint:rgba(243,238,229,.40); --ghost:rgba(243,238,229,.12);
  --sun:#f5a524; --sunsoft:rgba(245,165,36,.16);
}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1440px;height:900px;overflow:hidden;background:var(--ink);color:var(--text);font-family:Geist,system-ui,sans-serif;-webkit-font-smoothing:antialiased;font-feature-settings:"ss01","tnum" 0}
.serif{font-family:Fraunces,Georgia,serif;font-weight:600;letter-spacing:-.01em}
.av{display:inline-block;border-radius:50%;flex:none;box-shadow:0 0 0 1px rgba(0,0,0,.35)}
.av.init{display:inline-flex;align-items:center;justify-content:center;color:rgba(243,238,229,.86);font-weight:560;letter-spacing:.01em}
/* top bar */
.bar{position:absolute;left:0;right:0;top:0;height:84px;display:flex;align-items:center;padding:0 40px;z-index:20}
.brand{display:flex;align-items:center;gap:11px;font-size:17px}
.brand img{width:30px;height:30px;image-rendering:pixelated}
.places{position:absolute;left:50%;transform:translateX(-50%);display:flex;gap:34px;font-size:15px;color:var(--muted)}
.places span{position:relative;padding:6px 0}
.places .on{color:var(--text)}
.places .on:after{content:"";position:absolute;left:50%;bottom:-3px;width:18px;height:2px;margin-left:-9px;border-radius:2px;background:var(--sun)}
.me{margin-left:auto;display:flex;align-items:center;gap:14px;font-size:14px;color:var(--muted)}
.me b{color:var(--text);font-weight:500}
.sample{position:absolute;font-size:12px;color:var(--faint);letter-spacing:.01em}
`;

const page = (title, css, body) => `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title><style>${BASE_CSS}${css}</style></head><body>${body}</body></html>`;

const ALI = { name: "Ali", photo: "ali" };

function topBar(active) {
  return `<header class="bar">
    <div class="brand"><img src="${MARK}" alt=""><span class="serif">LifeFlow HQ</span></div>
    <nav class="places"><span class="${active === "building" ? "on" : ""}">Building</span><span class="${active === "management" ? "on" : ""}">Management</span></nav>
    <div class="me"><span>Sunday, 11:42 PM</span>${avatar(ALI, 34)}</div>
  </header>`;
}

/* ---------------------------------------------------------------- FRONT DOOR */
function meetingRoom() {
  const msgs = [
    ["COO", "Nothing ships today. One video waits for your yes."],
    ["CTO", "The sync retry fix is in review. Sam is reading it now."],
    ["CFO", "Training spend is 18 of 60 credits this month."],
    ["Chief AI Officer", "Training run #14 is at 4,180 of 10,000 steps. It should finish around 6 AM."],
    ["You", "Good. Let it run overnight."],
  ];
  const lines = msgs
    .map(([who, text]) => `<div class="m${who === "You" ? " you" : ""}"><div class="who">${who}</div><div class="say">${text}</div></div>`)
    .join("");
  return `
  <section class="room">
    <div class="kicker">The meeting room <span class="dot">·</span> since 10:04 PM</div>
    <h1 class="serif hello">Good evening, Ali.</h1>
    <p class="sub">Seven of nine are here. One thing needs you.</p>
    <div class="log">
      <div class="when">11:31 PM</div>
      ${lines}
      <div class="m"><div class="who">CMO</div><div class="say">“Study with me” is rendered. Posting waits for your yes.</div></div>
      <div class="askrow">
        <div class="ask">
          <div class="poster"><span class="play"></span><span class="len">0:42</span></div>
          <div class="askbody">
            <div class="needs"><i></i>Needs you</div>
            <h2 class="serif">Study with me</h2>
            <p class="meta">TikTok and Reels · posts Monday at 7:30 PM</p>
            <p class="why">Cut from Tuesday’s library shoot. Captions checked by Quality.</p>
            <div class="acts"><button class="yes">Yes, post it</button><button class="soft">Send changes</button><button class="ghost"><span class="tri"></span>Watch</button></div>
          </div>
        </div>
      </div>
    </div>
    <div class="reply"><span class="to">To the room <em></em></span><span class="ph">Reply, or ask anyone…</span><span class="send">Send</span></div>
  </section>`;
}

function inTheRoom() {
  const seats = [
    ["You, CEO", "here"],
    ["COO", "here"],
    ["CFO", "here"],
    ["Chief Product Officer", "here"],
    ["CTO", "here"],
    ["Quality and Security Manager", "asleep till 8"],
    ["Chief AI Officer", "here"],
    ["CMO", "typing"],
    ["Customer Feedback Manager", "here"],
    ["Head of Research", "asleep till 9"],
  ];
  return `<aside class="seats">
    <h3 class="serif">In the room</h3>
    ${seats.map(([t, s]) => `<div class="seat${s.startsWith("asleep") ? " away" : ""}${s === "typing" ? " typing" : ""}"><span>${t}</span><span>${s === "here" ? "" : s}</span></div>`).join("")}
    <p class="hint">Everyone else is here. Tap a title for a private 1:1.</p>
  </aside>`;
}

function alsoTonight() {
  return `<aside class="also">
    <h3 class="serif">Also tonight</h3>
    <div class="grp">
      <div class="lbl">Work in progress</div>
      <div class="w"><span>Sync retry fix</span><small>In review · CTO</small></div>
      <div class="w"><span>Student price page</span><small>Drafting · CFO</small></div>
      <div class="w"><span>Answer grader v2</span><small>Testing · Chief AI Officer</small></div>
    </div>
    <div class="grp">
      <div class="lbl">Training</div>
      <div class="w"><span>Run #14</span><small>4,180 of 10,000 steps · about 6 hours left</small></div>
      <div class="track"><i style="width:41.8%"></i></div>
    </div>
    <div class="grp">
      <div class="lbl">Latest videos</div>
      <div class="vids">
        <figure><div class="vt" style="background-image:url(${ART}researcher-working.webp);background-position:66% 30%"></div><figcaption>Study with me<small class="wait">Waits for you</small></figcaption></figure>
        <figure><div class="vt" style="background-image:url(${ART}support-working.webp);background-position:72% 30%"></div><figcaption>Night shift<small>Posted Fri</small></figcaption></figure>
        <figure><div class="vt" style="background-image:url(${ART}designer-working.webp);background-position:62% 35%"></div><figcaption>Bill day<small>Posted Wed</small></figcaption></figure>
      </div>
    </div>
  </aside>`;
}

const FRONT_CSS = `
.scene{position:absolute;inset:0;overflow:hidden}
.scene img{position:absolute;left:-20px;top:-40px;width:1480px;height:987px;object-fit:cover;filter:brightness(.78) saturate(.95) contrast(1.04)}
.grade{position:absolute;inset:0;background:
  radial-gradient(120% 90% at 52% 60%,transparent 30%,rgba(5,9,7,.70) 100%),
  linear-gradient(0deg,rgba(5,9,7,.86) 0,rgba(5,9,7,0) 34%),
  linear-gradient(180deg,rgba(5,9,7,.70) 0,rgba(5,9,7,0) 18%),
  linear-gradient(270deg,rgba(5,9,7,.88) 0,rgba(5,9,7,.55) 20%,rgba(5,9,7,0) 34%)}
.smoke{position:absolute;top:0;bottom:0;left:392px;width:656px;backdrop-filter:blur(26px) brightness(.42) saturate(.9);-webkit-mask-image:linear-gradient(90deg,transparent 0,#000 13%,#000 87%,transparent 100%)}
.room{position:absolute;left:444px;top:96px;width:556px;bottom:28px;display:flex;flex-direction:column}
.kicker{font-size:13.5px;color:var(--muted)}
.kicker .dot{margin:0 4px;color:var(--faint)}
.hello{font-size:42px;line-height:1.05;margin-top:12px}
.sub{font-size:16px;color:var(--muted);margin-top:10px}
.log{margin-top:26px;display:flex;flex-direction:column;gap:15px;flex:1}
.when{font-size:12px;color:var(--faint);padding-left:132px}
.m{display:grid;grid-template-columns:116px 1fr;column-gap:16px;align-items:baseline}
.who{font-size:13px;color:var(--muted);text-align:right;line-height:1.5}
.say{font-size:16.5px;line-height:1.5;color:var(--text)}
.m.you .who{color:var(--text)}
.m.you .say{color:rgba(243,238,229,.80)}
.askrow{margin-top:2px}
.ask{display:flex;gap:22px;padding:16px;border-radius:18px;background:rgba(14,20,17,.66);box-shadow:0 30px 70px -20px rgba(0,0,0,.7),0 0 0 1px rgba(245,165,36,.14),0 0 90px -10px rgba(245,165,36,.18)}
.poster{position:relative;width:112px;height:199px;border-radius:11px;flex:none;background:url(${ART}researcher-working.webp) 66% 35%/auto 120% no-repeat;box-shadow:inset 0 0 0 1px rgba(255,255,255,.08)}
.poster:after{content:"";position:absolute;inset:0;border-radius:11px;background:linear-gradient(180deg,rgba(0,0,0,0) 55%,rgba(0,0,0,.55))}
.play{position:absolute;left:50%;top:50%;width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;background:rgba(10,14,12,.55);backdrop-filter:blur(6px);z-index:1}
.play:after{content:"";position:absolute;left:16px;top:12px;border-left:12px solid var(--text);border-top:8px solid transparent;border-bottom:8px solid transparent}
.len{position:absolute;right:8px;bottom:7px;font-size:11.5px;color:var(--text);z-index:1;font-variant-numeric:tabular-nums}
.askbody{display:flex;flex-direction:column;padding-top:2px}
.needs{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--sun);font-weight:500}
.needs i{width:7px;height:7px;border-radius:50%;background:var(--sun);box-shadow:0 0 12px 2px rgba(245,165,36,.6)}
.ask h2{font-size:27px;margin-top:8px;line-height:1.1}
.meta{font-size:13.5px;color:var(--muted);margin-top:6px}
.why{font-size:14px;color:rgba(243,238,229,.78);margin-top:12px;line-height:1.45;max-width:340px}
.acts{display:flex;gap:8px;margin-top:auto;align-items:center}
button{font:inherit;border:0;cursor:pointer;white-space:nowrap;height:38px;padding:0 15px;border-radius:10px;font-size:14px;font-weight:520}
.yes{background:var(--sun);color:#1a1206}
.soft{background:rgba(243,238,229,.09);color:var(--text)}
.ghost{background:none;color:var(--muted);padding:0 8px;display:flex;align-items:center;gap:8px}
.tri{width:0;height:0;border-left:8px solid var(--muted);border-top:5px solid transparent;border-bottom:5px solid transparent}
.reply{margin-top:18px;height:50px;border-radius:14px;background:rgba(243,238,229,.065);display:flex;align-items:center;padding:0 8px 0 16px;gap:14px;font-size:14.5px}
.to{color:var(--text);display:flex;align-items:center;gap:7px;padding-right:14px;box-shadow:1px 0 0 var(--ghost)}
.to em{width:6px;height:6px;border-right:1.5px solid var(--muted);border-bottom:1.5px solid var(--muted);transform:rotate(45deg) translateY(-2px)}
.ph{color:var(--faint);flex:1}
.send{height:34px;padding:0 14px;border-radius:9px;background:rgba(243,238,229,.10);display:flex;align-items:center;color:var(--muted)}
/* left: the stairs and the seats */
.way{position:absolute;left:150px;top:236px;display:flex;align-items:flex-start;gap:14px}
.pin{position:relative;width:22px;height:22px;margin-top:3px;border-radius:50%;box-shadow:0 0 0 1.5px rgba(243,238,229,.85),0 0 0 9px rgba(243,238,229,.10)}
.pin:after{content:"";position:absolute;left:7px;top:7px;width:8px;height:8px;border-radius:50%;background:var(--text)}
.way .t{font-size:21px;line-height:1.1;text-shadow:0 2px 18px rgba(0,0,0,.8)}
.way small{display:block;font-size:13px;color:var(--muted);margin-top:5px;text-shadow:0 1px 10px rgba(0,0,0,.9)}
.way .key{display:inline-flex;margin-top:10px;font-size:12px;color:var(--text);background:rgba(10,14,12,.6);backdrop-filter:blur(6px);padding:5px 9px;border-radius:7px;gap:6px;align-items:center}
.way .key b{font-weight:500;color:var(--muted)}
.seats{position:absolute;left:48px;bottom:36px;width:292px}
.seats h3{font-size:19px;margin-bottom:12px}
.seat{display:flex;justify-content:space-between;font-size:14px;line-height:1;padding:6.5px 0;color:var(--text)}
.seat span:last-child{color:var(--muted);font-size:13px}
.seat.away{color:var(--faint)}
.seat.away span:last-child{color:var(--faint)}
.seat.typing span:last-child{color:var(--text)}
.hint{font-size:12.5px;color:var(--faint);margin-top:12px}
/* right: also tonight */
.also{position:absolute;right:44px;top:120px;width:272px}
.also h3{font-size:19px}
.grp{margin-top:26px}
.lbl{font-size:12.5px;color:var(--faint);margin-bottom:10px}
.w{display:flex;flex-direction:column;margin-bottom:11px}
.w span{font-size:14.5px}
.w small{font-size:12.5px;color:var(--muted);margin-top:3px}
.track{height:3px;border-radius:3px;background:rgba(243,238,229,.12);margin-top:2px}
.track i{display:block;height:100%;border-radius:3px;background:rgba(243,238,229,.82)}
.vids{display:flex;gap:10px}
.vids figure{width:84px}
.vt{width:84px;height:149px;border-radius:9px;background-size:auto 115%;background-repeat:no-repeat;box-shadow:inset 0 0 0 1px rgba(255,255,255,.07)}
.vids figcaption{font-size:12.5px;margin-top:8px;line-height:1.3}
.vids small{display:block;color:var(--faint);font-size:11.5px;margin-top:2px}
.vids small.wait{color:var(--sun)}
`;

function frontDoor() {
  return page(
    "HQ, front door",
    FRONT_CSS,
    `<div class="scene"><img src="${ART}lounge.webp" alt=""><div class="grade"></div><div class="smoke"></div></div>
    ${topBar("building")}
    <div class="way"><span class="pin"></span><div><div class="serif t">Upstairs</div><small>Management · the whole company</small><span class="key">Walk up <b>M</b></span></div></div>
    ${inTheRoom()}
    ${meetingRoom()}
    ${alsoTonight()}
    <div class="sample" style="right:44px;bottom:24px">Sample data</div>`,
  );
}

/* ---------------------------------------------------------------- MANAGEMENT */
const HEADS = [
  { t: "CFO", name: "Victor Hale", photo: "victor", team: [{ name: "Ruth Kim" }] },
  { t: "Chief Product Officer", name: "Owen Park", team: [{ name: "Nina Brooks", photo: "nina" }, { name: "Ethan Ross" }] },
  { t: "CTO", name: "Priya Shah", team: [{ name: "Sam Ortiz", photo: "sam" }, { name: "Leo Chen" }, { name: "Ava Kim" }, { name: "Ben Carter" }] },
  { t: "Quality and Security", name: "Grace Moreno", away: 1, team: [{ name: "Tara Nguyen", away: 1 }, { name: "Daniel Ross", photo: "daniel", away: 1 }, { name: "Hannah Wolfe", away: 1 }] },
  { t: "Chief AI Officer", name: "Kenji Mori", team: [{ name: "Sofia Alvarez" }, { name: "Ezra Lane" }, { name: "Mina Patel", photo: "mina" }] },
  { t: "CMO", name: "Chloe Dubois", photo: "chloe", sel: 1, team: [{ name: "Marcus Hill" }, { name: "Zoe Adams" }, { name: "Jade Morgan" }, { name: "Liam Foster", paused: 1 }] },
  { t: "Customer Feedback", name: "Rosa Delgado", photo: "rosa", team: [{ name: "Noah Price" }] },
  { t: "Head of Research", name: "Aaron Blake", away: 1, team: [] },
];

function tree(geo) {
  const { x0, colW, yYou, yCoo, yBus, yHead, yTeam } = geo;
  const cx = (i) => x0 + colW * i + colW / 2;
  const mid = x0 + (colW * 8) / 2;
  const sel = HEADS.findIndex((h) => h.sel);
  const L = "rgba(243,238,229,.16)";
  const S = "rgba(245,165,36,.75)";
  let svg = `<svg class="wires" width="1440" height="900" viewBox="0 0 1440 900">`;
  svg += `<path d="M${mid} ${yYou + 30} V${yCoo - 30}" stroke="${S}" stroke-width="1.5" fill="none"/>`;
  svg += `<path d="M${mid} ${yCoo + 32} V${yBus}" stroke="${S}" stroke-width="1.5" fill="none"/>`;
  svg += `<path d="M${cx(0)} ${yBus} H${cx(7)}" stroke="${L}" stroke-width="1" fill="none"/>`;
  svg += `<path d="M${mid} ${yBus} H${cx(sel)}" stroke="${S}" stroke-width="1.5" fill="none"/>`;
  HEADS.forEach((h, i) => {
    svg += `<path d="M${cx(i)} ${yBus} V${yHead - 30}" stroke="${i === sel ? S : L}" stroke-width="${i === sel ? 1.5 : 1}" fill="none"/>`;
    if (h.team.length) svg += `<path d="M${cx(i)} ${yHead + 74} V${yTeam + (h.team.length - 1) * 66 - 4}" stroke="${L}" stroke-width="1" fill="none"/>`;
  });
  svg += `</svg>`;

  let html = svg;
  html += `<div class="node top" style="left:${mid}px;top:${yYou - 26}px">${avatar(ALI, 52)}<div><b>Ali</b><small>CEO · you</small></div></div>`;
  html += `<div class="node top" style="left:${mid}px;top:${yCoo - 26}px">${avatar({ name: "Maya Lin" }, 52)}<div><b>Maya Lin</b><small>COO · runs the floor</small></div></div>`;
  HEADS.forEach((h, i) => {
    const cls = ["head", h.away ? "away" : "", h.sel ? "sel" : ""].join(" ");
    html += `<div class="${cls}" style="left:${cx(i) - colW / 2}px;top:${yHead - 28}px;width:${colW}px">${avatar(h, 56)}<b>${h.name}</b><small>${h.t}</small></div>`;
    h.team.forEach((m, j) => {
      const c = ["mate", m.away ? "away" : "", m.paused ? "paused" : ""].join(" ");
      html += `<div class="${c}" style="left:${cx(i) - colW / 2}px;top:${yTeam + j * 66 - 16}px;width:${colW}px">${avatar(m, 32)}<span>${m.name}</span>${m.paused ? "<em>Paused</em>" : ""}</div>`;
    });
  });
  return html;
}

const MGMT_CSS = `
.light{position:absolute;inset:0;overflow:hidden}
.light img{position:absolute;left:-60px;top:-160px;width:1560px;filter:blur(46px) brightness(.55) saturate(1.1);opacity:.95;-webkit-mask-image:linear-gradient(180deg,#000 0,rgba(0,0,0,.55) 38%,transparent 66%)}
.light:after{content:"";position:absolute;inset:0;background:radial-gradient(60% 50% at 46% 0%,rgba(245,165,36,.10),transparent 70%),linear-gradient(180deg,rgba(11,18,15,.2),rgba(11,18,15,.0) 30%)}
.side{position:absolute;left:40px;top:132px;width:150px;display:flex;flex-direction:column;gap:4px}
.side a{display:flex;justify-content:space-between;align-items:center;font-size:15px;color:var(--muted);padding:9px 0 9px 14px;position:relative;text-decoration:none}
.side a.on{color:var(--text)}
.side a.on:before{content:"";position:absolute;left:0;top:50%;width:2px;height:16px;margin-top:-8px;border-radius:2px;background:var(--sun)}
.side a em{font-style:normal;font-size:12.5px;color:var(--faint)}
.side a em.sun{color:var(--sun);font-weight:560}
.down{position:absolute;left:54px;bottom:62px;font-size:13.5px;color:var(--muted);display:flex;align-items:center;gap:9px}
.down i{width:7px;height:7px;border-left:1.5px solid var(--muted);border-bottom:1.5px solid var(--muted);transform:rotate(-45deg) translateY(-2px)}
.head-t{position:absolute;left:236px;top:104px}
.head-t h1{font-size:36px;line-height:1.05}
.head-t p{font-size:14.5px;color:var(--muted);margin-top:9px}
.wires{position:absolute;left:0;top:0;pointer-events:none}
.node.top{position:absolute;transform:translateX(-26px);display:flex;align-items:center;gap:14px}
.node b{display:block;font-size:15.5px;font-weight:560}
.node small{display:block;font-size:12.5px;color:var(--muted);margin-top:3px}
.head{position:absolute;display:flex;flex-direction:column;align-items:center;text-align:center}
.head b{font-size:13.5px;font-weight:560;margin-top:10px;white-space:nowrap}
.head small{font-size:12px;color:var(--muted);margin-top:3px;line-height:1.3;padding:0 4px}
.head.sel .av{box-shadow:0 0 0 2px var(--ink),0 0 0 3.5px var(--sun),0 0 28px 4px rgba(245,165,36,.35)}
.head.away .av,.mate.away .av{opacity:.42;filter:grayscale(.5)}
.head.away b,.mate.away span{color:var(--faint)}
.mate{position:absolute;display:flex;flex-direction:column;align-items:center}
.mate .av{box-shadow:0 0 0 3px var(--ink)}
.mate span{font-size:12px;color:rgba(243,238,229,.82);margin-top:6px;white-space:nowrap;background:var(--ink);padding:0 4px}
.mate em{font-style:normal;font-size:11px;color:var(--faint);background:var(--ink);padding:0 4px}
.mate.paused .av{opacity:.55}
/* person */
.person{position:absolute;right:28px;top:96px;bottom:28px;width:372px;border-radius:24px;background:rgba(243,238,229,.035);padding:12px;display:flex;flex-direction:column}
.shot{height:190px;border-radius:16px;background:url(${ART}marketing-working.webp) 62% 40%/auto 160% no-repeat;position:relative}
.shot:after{content:"";position:absolute;inset:0;border-radius:16px;background:linear-gradient(180deg,rgba(0,0,0,0) 50%,rgba(11,18,15,.55))}
.shot span{position:absolute;left:14px;bottom:12px;z-index:1;font-size:12.5px;color:var(--text);display:flex;align-items:center;gap:7px}
.shot span i{width:6px;height:6px;border-radius:50%;background:#9fd3a8;box-shadow:0 0 10px 2px rgba(159,211,168,.5)}
.pbody{padding:20px 12px 6px;display:flex;flex-direction:column;flex:1}
.pbody h2{font-size:31px;line-height:1.05}
.role{font-size:14.5px;color:var(--muted);margin-top:7px}
.quote{font-family:Fraunces,serif;font-weight:600;font-size:16px;line-height:1.45;color:rgba(243,238,229,.86);margin-top:16px;padding-left:14px;box-shadow:inset 2px 0 0 var(--ghost)}
.quote small{display:block;font-family:Geist,sans-serif;font-weight:400;font-size:12px;color:var(--faint);margin-top:6px}
.facts{margin-top:10px;display:flex;flex-direction:column}
.f{display:flex;justify-content:space-between;align-items:center;padding:7px 0;font-size:14px}
.f>span:first-child{color:var(--muted);font-size:13px}
.f .v{display:flex;align-items:center;gap:8px}
.bud{width:100%;height:3px;border-radius:3px;background:rgba(243,238,229,.12);margin:-2px 0 6px}
.bud i{display:block;height:100%;width:55%;border-radius:3px;background:rgba(243,238,229,.82)}
.doing{display:flex;gap:14px;align-items:center;margin-top:14px;padding:10px;border-radius:14px;background:rgba(243,238,229,.045)}
.dp{width:38px;height:62px;border-radius:7px;background:url(${ART}researcher-working.webp) 66% 35%/auto 120% no-repeat;flex:none}
.doing small{display:block;font-size:12px;color:var(--faint)}
.doing b{display:block;font-family:Fraunces,serif;font-weight:600;font-size:17px;margin-top:3px}
.doing span{display:block;font-size:13px;color:var(--sun);margin-top:3px}
.doing u{text-decoration:none;color:var(--text);font-weight:520}
.pacts{display:flex;gap:8px;margin-top:auto}
.pacts button{font:inherit;border:0;height:42px;border-radius:11px;font-size:14.5px;font-weight:540;padding:0 18px}
.talk{flex:1;background:var(--text);color:#131a16}
.pause{background:rgba(243,238,229,.09);color:var(--text)}
`;

function management() {
  const geo = { x0: 224, colW: 102, yYou: 226, yCoo: 314, yBus: 376, yHead: 432, yTeam: 562 };
  return page(
    "HQ, management",
    MGMT_CSS,
    `<div class="light"><img src="${ART}lounge.webp" alt=""></div>
    ${topBar("management")}
    <nav class="side">
      <a class="on">People <em>28</em></a>
      <a>Approvals <em class="sun">1</em></a>
      <a>Work <em>3</em></a>
      <a>Training <em>#14</em></a>
      <a>Videos <em>12</em></a>
    </nav>
    <div class="down"><i></i>Back to the meeting room</div>
    <div class="head-t"><h1 class="serif">The company</h1><p>You, Maya and eight heads with their teams. Dimmed people are asleep.</p></div>
    ${tree(geo)}
    <section class="person">
      <div class="shot"><span><i></i>In her room · working</span></div>
      <div class="pbody">
        <h2 class="serif">Chloe Dubois</h2>
        <div class="role">Chief Marketing Officer</div>
        <div class="quote">“Study with me” is rendered. Posting waits for your yes.<small>In the meeting room, 11:38 PM</small></div>
        <div class="facts">
          <div class="f"><span>Reports to</span><span class="v">${avatar({ name: "Maya Lin" }, 22)}Maya Lin, COO</span></div>
          <div class="f"><span>Team</span><span class="v">Marcus, Zoe, Jade, Liam</span></div>
          <div class="f"><span>Shift</span><span class="v">On until 2 AM</span></div>
          <div class="f"><span>Budget used</span><span class="v">11 of 20 credits</span></div>
          <div class="bud"><i></i></div>
        </div>
        <div class="doing"><div class="dp"></div><div><small>Working on</small><b>Study with me</b><span>Waits for your yes · <u>Review</u></span></div></div>
        <div class="pacts"><button class="talk">Talk to Chloe</button><button class="pause">Pause</button></div>
      </div>
    </section>
    <div class="sample" style="left:54px;bottom:28px">Sample data</div>`,
  );
}

/* ---------------------------------------------------------------- TRANSITION */
// Going upstairs: the camera rises. The meeting room sinks below a lit floor edge,
// management comes down from above, already lit by the same lamps.
const TRANS_CSS = `
.below{position:absolute;inset:0;transform:translateY(318px);}
.below .scene img{transform-origin:20% 30%;transform:scale(1.06);filter:brightness(.58) saturate(.95) blur(1.2px)}
.below .room,.below .seats,.below .also{opacity:.2;filter:blur(1.6px)}
.below .way .pin{box-shadow:0 0 0 1.5px var(--sun),0 0 0 12px rgba(245,165,36,.16),0 0 40px 10px rgba(245,165,36,.28)}
.below .way .pin:after{background:var(--sun)}
.below .way .key{display:none}
.above{position:absolute;left:0;right:0;top:0;height:560px;overflow:hidden;background:var(--ink);-webkit-mask-image:linear-gradient(180deg,#000 0,#000 84%,transparent 100%)}
.above .inner{position:absolute;inset:0;transform:translateY(-32px)}
.above .head,.above .head-t{opacity:.9}
.edge{position:absolute;left:0;right:0;top:470px;height:120px;background:radial-gradient(50% 40% at 50% 50%,rgba(245,165,36,.20),transparent 70%);pointer-events:none}
.edge:after{content:"";position:absolute;left:12%;right:12%;top:59px;height:1px;background:linear-gradient(90deg,transparent,rgba(245,190,110,.55),transparent)}
.places .slide{position:absolute;bottom:-3px;height:2px;border-radius:2px;background:var(--sun);left:28px;width:92px}
.going{position:absolute;left:50%;bottom:34px;transform:translateX(-50%);font-size:13px;color:var(--muted);display:flex;align-items:center;gap:10px;background:rgba(10,14,12,.55);backdrop-filter:blur(10px);padding:8px 14px;border-radius:99px}
.going i{width:7px;height:7px;border-left:1.5px solid var(--muted);border-top:1.5px solid var(--muted);transform:rotate(45deg) translateY(2px)}
`;

function transition() {
  const geo = { x0: 224, colW: 102, yYou: 226, yCoo: 314, yBus: 376, yHead: 432, yTeam: 562 };
  const css = FRONT_CSS + MGMT_CSS + TRANS_CSS;
  const t = tree(geo).replace(/<div class="mate[\s\S]*?<\/div>/g, "").replace(/<path d="M[\d.]+ 50[\d.]+ V[\d.]+"[^>]*\/>/g, "");
  return page(
    "HQ, going upstairs",
    css,
    `<div class="below">
      <div class="scene"><img src="${ART}lounge.webp" alt=""><div class="grade"></div><div class="smoke"></div></div>
      <div class="way"><span class="pin"></span><div><div class="serif t">Upstairs</div><small>Management · the whole company</small><span class="key"></span></div></div>
      ${inTheRoom()}
      ${meetingRoom()}
      ${alsoTonight()}
    </div>
    <div class="above"><div class="light"><img src="${ART}lounge.webp" alt=""></div>
      <div class="inner"><div class="head-t"><h1 class="serif">The company</h1><p>You, Maya and eight heads with their teams. Dimmed people are asleep.</p></div>${t}</div>
    </div>
    <div class="edge"></div>
    <div class="going"><i></i>Going upstairs to Management</div>
    <header class="bar">
      <div class="brand"><img src="${MARK}" alt=""><span class="serif">LifeFlow HQ</span></div>
      <nav class="places"><span>Building</span><span style="color:var(--text)">Management</span><i class="slide"></i></nav>
      <div class="me"><span>Sunday, 11:42 PM</span>${avatar(ALI, 34)}</div>
    </header>`,
  );
}

async function main() {
  const screens = { "front-door": frontDoor(), management: management(), transition: transition() };
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  for (const [name, html] of Object.entries(screens)) {
    const file = path.join(OUT, `${name}.html`);
    fs.writeFileSync(file, html);
    const p = await ctx.newPage();
    await p.goto("file://" + file);
    await p.evaluate(() => document.fonts.ready);
    await p.evaluate(() => Promise.all([...document.images].map((i) => (i.complete ? 1 : new Promise((r) => (i.onload = i.onerror = r))))));
    await p.waitForTimeout(400);
    await p.screenshot({ path: path.join(OUT, `${name}-laptop.png`) });
    await p.close();
    console.log("wrote", name);
  }
  await browser.close();
}
main();
