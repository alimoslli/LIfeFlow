// Management: the same building seen from above, as a map. Each arch is a department's room; select a person to see them.
const { O, face, initials, avatar, top, page, CEO, COO, HEADS } = require('./common.cjs');

const ROOM_IMG = {
  cfo: 'assistant-working',
  cpo: 'designer-working',
  cto: 'developer-working',
  qa: 'qa-asleep',
  ai: 'ailab-working',
  cmo: 'marketing-working',
  cx: 'support-working',
  research: 'researcher-asleep',
};
const ASLEEP = { qa: 'Asleep till 8', research: 'Asleep till 9' };
const SELECTED = 'cmo';

// Map geometry (CSS px).
const MAP_L = 40;
const ARCH_W = 116;
const GAP = 9;
const ARCH_TOP = 300;
const centers = HEADS.map((_, i) => MAP_L + i * (ARCH_W + GAP) + ARCH_W / 2);
const MAP_C = (centers[0] + centers[centers.length - 1]) / 2;

const member = ([name, role, photo]) => `<div class="mem">${photo ? face(photo, 30) : initials(name, 30)}<b>${name}</b><span>${role}</span></div>`;

const arch = (h, i) => {
  const sel = h.key === SELECTED;
  const asleep = ASLEEP[h.key];
  return `<div class="arch ${sel ? 'sel' : ''} ${asleep ? 'asleep' : ''}" style="left:${MAP_L + i * (ARCH_W + GAP)}px">
    <img class="glimpse" src="${O}${ROOM_IMG[h.key]}.webp" alt="">
    <div class="head">${avatar(h, 46)}<b>${h.name}</b><span>${h.title}</span>${asleep ? `<em>${asleep}</em>` : ''}</div>
    <div class="team">${h.team.map(member).join('')}</div>
  </div>`;
};

const extra = `
.places{position:absolute;left:40px;top:92px;display:flex;gap:24px;font-size:14px;color:var(--muted)}
.places .on{color:var(--text)}
.places sup{display:inline-flex;align-items:center;justify-content:center;min-width:17px;height:17px;padding:0 5px;margin-left:6px;border-radius:9px;background:var(--sun);color:var(--sun-ink);font-size:11px;font-weight:600;vertical-align:1px}
.back{position:absolute;left:40px;bottom:26px;font-size:12.5px;color:var(--faint)}
.back b{color:var(--muted);font-weight:500}

.map{position:absolute;inset:0}
.wire{position:absolute;background:rgba(241,235,223,.16)}
.wire.hot{background:rgba(241,235,223,.62)}
.node{position:absolute;display:flex;align-items:center;gap:12px;transform:translateX(-24px)}
.node b{display:block;font-weight:500;font-size:14.5px}
.node span{display:block;font-size:12.5px;color:var(--muted)}
.node .face{box-shadow:0 0 0 3px var(--night), 0 0 0 4px rgba(241,235,223,.35)}
.node.coo .face{box-shadow:0 0 0 3px var(--night), 0 0 0 4.5px rgba(241,235,223,.7)}

.arch{position:absolute;top:${ARCH_TOP}px;width:${ARCH_W}px;padding-bottom:26px;min-height:300px;border-radius:${ARCH_W / 2}px ${ARCH_W / 2}px 12px 12px;overflow:hidden;
  background:#111612;box-shadow:inset 0 0 0 1px rgba(214,170,110,.16)}
.arch .glimpse{position:absolute;left:0;top:0;width:100%;height:170px;object-fit:cover;object-position:62% 40%;opacity:.22;filter:saturate(.7)}
.arch::after{content:"";position:absolute;left:0;right:0;top:40px;height:140px;background:linear-gradient(180deg,rgba(17,22,18,0),#111612);pointer-events:none}
.arch > div{position:relative;z-index:1}
.arch.sel{background:#19201a;box-shadow:inset 0 0 0 1.5px rgba(241,235,223,.7), 0 30px 80px rgba(0,0,0,.45)}
.arch.sel .glimpse{opacity:.55;filter:none}
.arch.sel::after{background:linear-gradient(180deg,rgba(25,32,26,0),#19201a)}
.arch.asleep .head,.arch.asleep .team{opacity:.5}
.head{padding:34px 8px 0;display:flex;flex-direction:column;align-items:center;text-align:center}
.head .face{box-shadow:0 0 0 3px #111612, 0 0 0 4px rgba(241,235,223,.3)}
.arch.sel .head .face{box-shadow:0 0 0 3px #19201a, 0 0 0 4.5px var(--text)}
.head b{margin-top:10px;font-weight:500;font-size:13.5px;line-height:1.2}
.head span{margin-top:3px;font-size:11.5px;line-height:1.25;color:var(--muted)}
.head em{margin-top:4px;font-style:normal;font-size:11px;color:var(--faint)}
.team{margin:20px 8px 0;padding-top:16px;display:flex;flex-direction:column;gap:14px;box-shadow:inset 0 1px 0 rgba(241,235,223,.07)}
.mem{display:flex;flex-direction:column;align-items:center;text-align:center}
.mem b{margin-top:6px;font-weight:500;font-size:12px;line-height:1.2}
.mem span{margin-top:2px;font-size:10.5px;line-height:1.25;color:var(--faint)}
.mem .face.ini{background:#22261f;color:#bdb5a3}

/* the selected person */
.panel{position:absolute;left:1068px;right:40px;top:88px;bottom:26px;display:flex;flex-direction:column}
.panel .pic{position:relative;height:262px;border-radius:166px 166px 14px 14px / 130px 130px 14px 14px;overflow:hidden;box-shadow:0 0 0 6px #2a1f16, 0 0 0 7px rgba(214,170,110,.4), 0 30px 80px rgba(0,0,0,.5)}
.panel .pic img{width:100%;height:100%;object-fit:cover;object-position:70% 50%}
.panel h2{margin-top:24px;font-size:34px;line-height:1.05}
.panel .role{margin-top:6px;color:var(--muted);font-size:15px}
.facts{margin-top:22px;display:grid;grid-template-columns:92px 1fr;row-gap:12px;column-gap:14px;font-size:14px}
.facts dt{color:var(--faint)}
.facts dd{color:var(--text);display:flex;align-items:center;gap:8px}
.meter{margin-top:8px;height:3px;border-radius:2px;background:rgba(241,235,223,.1);width:100%}
.meter i{display:block;height:3px;border-radius:2px;background:var(--text)}
.now{margin-top:20px;font-size:14px;color:var(--text);line-height:1.45}
.now .k{color:var(--sun);font-size:12.5px;display:block;margin-bottom:2px}
.now a{color:var(--muted);text-decoration:none}
.recent{margin-top:22px;font-size:14px;display:flex;flex-direction:column;gap:6px}
.recent .k{font-size:12.5px;color:var(--faint)}
.recent span{color:var(--faint);margin-left:8px}
.panel .acts{margin-top:auto;display:flex;gap:8px}
.panel .acts .btn{height:44px;padding:0 22px;font-size:14.5px}
`;

// Wires: CEO -> COO -> bus -> each arch. The selected person's chain is lit.
const busY = ARCH_TOP - 34;
const selX = centers[HEADS.findIndex((h) => h.key === SELECTED)];
const wires = [
  `<div class="wire hot" style="left:${MAP_C}px;top:146px;width:1.5px;height:${208 - 146}px"></div>`,
  `<div class="wire hot" style="left:${MAP_C}px;top:${208 + 52}px;width:1.5px;height:${busY - 260}px"></div>`,
  `<div class="wire" style="left:${centers[0]}px;top:${busY}px;width:${centers[centers.length - 1] - centers[0]}px;height:1px"></div>`,
  `<div class="wire hot" style="left:${MAP_C}px;top:${busY}px;width:${selX - MAP_C}px;height:1.5px"></div>`,
  ...centers.map((x, i) => `<div class="wire ${HEADS[i].key === SELECTED ? 'hot' : ''}" style="left:${x}px;top:${busY}px;width:${HEADS[i].key === SELECTED ? 1.5 : 1}px;height:34px"></div>`),
].join('');

const right = `<span class="sample">Sample data</span><span>Sunday, 11:42 PM</span>${face('penthouse', 32)}<span><b>You</b>, in since 9:38</span>`;

const body = `
${top('management', right)}
<nav class="places"><span class="on">People</span><span>Approvals<sup>1</sup></span><span>Work</span><span>Training</span><span>Videos</span></nav>
<div class="map">
  ${wires}
  <div class="node" style="left:${MAP_C - 0}px;top:98px">${face('penthouse', 48)}<div><b>You</b><span>CEO</span></div></div>
  <div class="node coo" style="left:${MAP_C - 2}px;top:208px">${initials('Maya Lin', 52)}<div><b>Maya Lin</b><span>COO, runs the meeting room</span></div></div>
  ${HEADS.map(arch).join('')}
</div>

<aside class="panel">
  <div class="pic"><img src="${O}marketing-working.webp" alt=""></div>
  <h2 class="serif">Chloe Dubois</h2>
  <div class="role">Chief Marketing Officer</div>
  <dl class="facts">
    <dt>Reports to</dt><dd>${initials('Maya Lin', 22)}Maya Lin, COO</dd>
    <dt>Team</dt><dd>4 people, all on shift</dd>
    <dt>Shift</dt><dd>8 AM to 11:30 PM, on now</dd>
    <dt>Budget</dt><dd style="display:block">22 of 40 credits this month<div class="meter"><i style="width:55%"></i></div></dd>
  </dl>
  <div class="now"><span class="k">Waits for your yes</span>‘Study with me’, 0:42, for TikTok and Reels. <a>Open it</a></div>
  <div class="recent">
    <div class="k">Lately</div>
    <div>‘Night routine’ posted Thursday<span>3,400 views</span></div>
    <div>Campus partner list<span>12 of 30 schools</span></div>
  </div>
  <div class="acts"><span class="btn paper">Talk to Chloe</span><span class="btn">Pause</span></div>
</aside>

`;

module.exports = { html: page('Headquarters: management', body, extra), extra, arch, centers, MAP_C, ARCH_TOP };
