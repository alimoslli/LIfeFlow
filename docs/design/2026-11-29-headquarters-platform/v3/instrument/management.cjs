const { css, O, MARK } = require('./base.cjs');
const { heads, avatar } = require('./roster.cjs');
const crop = (src, w, h, cx, cy, k) => `background-image:url('${O}${src}');background-size:${960*k}px ${640*k}px;background-position:${w/2-cx*k}px ${h/2-cy*k}px;`;

const L = 44, W = 968, N = 8, CW = W / N;
const cx = i => L + CW * i + CW / 2;
const MID = L + W / 2;
const SEL = 5; // Chloe
const Y = { ceo: 196, coo: 322, bus: 444, head: 462 };
const ink = '#191c19', rule = 'rgba(25,28,25,.16)';
let lines = '';
const ln = (x1,y1,x2,y2,on) => lines += `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${on?ink:rule}" stroke-width="${on?1.5:1}" fill="none"/>`;
ln(MID, Y.ceo+104, MID, Y.coo-6, 1);
ln(MID, Y.coo+104, MID, Y.bus, 1);
ln(cx(0), Y.bus, cx(N-1), Y.bus, 0);
ln(MID, Y.bus, cx(SEL), Y.bus, 1);
for (let i=0;i<N;i++) ln(cx(i), Y.bus, cx(i), Y.head-6, i===SEL);
const cols = heads.map((h,i)=>`<div class="col ${i===SEL?'sel':''}" style="left:${L+CW*i}px;top:${Y.head-14}px;width:${CW}px">
  <div class="hd ${h.off?'off':''}">${avatar(h.name,h.photo||h.tint,46,'margin:0 auto')}<b>${h.name}</b><span>${h.title}</span></div>
  ${h.team.length?`<div class="team">${h.team.map(([n,r,k,off])=>`<div class="tm ${off?'off':''}">${avatar(n,k,22)}<div><b>${n}</b><span>${r}</span></div></div>`).join('')}</div>`:`<div class="alone">No team yet</div>`}
</div>`).join('');
const html = `<!doctype html><html><head><meta charset="utf-8"><title>Headquarters</title><style>${css}
.band{position:absolute;left:0;top:0;width:1440px;height:176px;overflow:hidden;background:var(--night)}
.band img{position:absolute;left:250px;top:-330px;width:1190px;height:793px;filter:saturate(.9)}
.band:after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(11,15,13,1) 0,rgba(11,15,13,.96) 280px,rgba(11,15,13,.45) 620px,rgba(11,15,13,.25) 1000px,rgba(11,15,13,.55)),linear-gradient(0deg,rgba(11,15,13,.5),rgba(11,15,13,0) 60px)}
.top{position:absolute;z-index:3;left:56px;right:56px;top:22px;display:flex;align-items:center;color:#f4efe5}
.brand{display:flex;align-items:center;gap:10px;font-weight:560;font-size:15px}
.brand img{width:26px;height:26px}
.places{display:flex;gap:28px;margin-left:56px;font-size:14px}
.places a{color:rgba(244,239,229,.55);padding:6px 0}
.places a.on{color:#f4efe5;box-shadow:inset 0 -1.5px 0 #f4efe5}
.meta{margin-left:auto;display:flex;gap:24px;font-size:13px;color:rgba(244,239,229,.6)}
.title{position:absolute;z-index:3;left:56px;top:84px;color:#f4efe5;display:flex;align-items:baseline;gap:22px}
.title h1{font-size:44px;line-height:1}
.title p{font-size:15px;color:rgba(244,239,229,.66)}
.sub{position:absolute;z-index:3;left:56px;top:142px;display:flex;gap:30px;font-size:14px;color:rgba(244,239,229,.6)}
.sub a{padding-bottom:10px}
.sub a.on{color:#f4efe5;box-shadow:inset 0 -2px 0 var(--sun)}
.sub sup{font-size:11px;color:var(--sun);margin-left:4px;font-weight:600;vertical-align:4px}

svg.tree{position:absolute;left:0;top:0;width:1440px;height:900px;z-index:1}
.node{position:absolute;z-index:2;text-align:center;width:200px;margin-left:-100px}
.node b,.hd b{display:block;font-size:14px;font-weight:560;margin-top:8px}
.node span,.hd span{display:block;font-size:12.5px;color:var(--muted);line-height:1.35;margin-top:1px}
.col{position:absolute;z-index:2;padding:14px 0 20px;border-radius:14px}
.col.sel{background:var(--sheet);box-shadow:0 12px 34px -16px rgba(40,30,15,.3)}
.hd{text-align:center;padding:0 6px;min-height:126px}
.team{position:relative;margin-top:26px;padding:0 6px 0 12px;display:flex;flex-direction:column;gap:11px}
.team:before{content:'';position:absolute;left:23px;top:-18px;height:18px;width:calc(50% - 23px);border-top:1px solid var(--ln);border-left:1px solid var(--ln)}
.team:after{content:'';position:absolute;left:calc(50% - .5px);top:-28px;height:10px;border-left:1px solid var(--ln)}
.tm{position:relative;display:flex;gap:9px;align-items:flex-start}
.tm:not(:last-child):after{content:'';position:absolute;left:11px;top:22px;height:calc(100% - 11px);border-left:1px solid var(--ln)}
.col{--ln:rgba(25,28,25,.16)} .col.sel{--ln:#191c19}
.col.sel .team:before,.col.sel .team:after,.col.sel .tm:after{border-width:1.5px}
.alone{margin-top:30px;text-align:center;font-size:12px;color:var(--faint)}
.hd.off .av,.hd.off .mono,.tm.off .av,.tm.off .mono{filter:grayscale(1);opacity:.45}
.hd.off b{color:var(--muted)}
.col.sel .hd .av{box-shadow:0 0 0 2px var(--paper),0 0 0 3.5px var(--ink)}
.tm b{display:block;font-size:12.5px;font-weight:540;line-height:1.25}
.tm span{display:block;font-size:11.5px;color:var(--muted);line-height:1.3;margin-top:2px}
.tm.off b{color:var(--muted)}
.tm.none span{font-style:normal;padding-left:2px}
.key{position:absolute;left:56px;bottom:30px;font-size:12.5px;color:var(--muted)}

.sheet{position:absolute;z-index:4;left:1032px;top:124px;width:408px;bottom:0;background:var(--sheet);border-radius:16px 0 0 0;
  box-shadow:0 30px 80px -20px rgba(40,30,15,.3),0 2px 6px rgba(40,30,15,.06);padding:24px 32px}
.portrait{height:212px;border-radius:12px;position:relative;overflow:hidden}
.portrait span{position:absolute;left:12px;bottom:12px;font-size:12px;color:#fff;background:rgba(10,12,10,.5);backdrop-filter:blur(6px);padding:3px 9px;border-radius:7px}
.sheet h2{font-size:30px;line-height:1.05;margin-top:22px}
.sheet .role{font-size:14.5px;color:var(--ink2);margin-top:6px}
dl{display:grid;grid-template-columns:96px 1fr;row-gap:15px;margin-top:24px;font-size:13.5px;align-items:center}
dt{color:var(--muted)}
dd{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.stack{display:flex}
.stack>*{margin-right:-3px}
.bar{flex-basis:100%;height:2px;background:var(--rule);position:relative;margin-top:2px}
.bar i{position:absolute;left:0;top:0;bottom:0;background:var(--ink)}
.acts{display:flex;gap:6px;margin-top:26px}
.btn{height:44px;border-radius:11px;padding:0 22px;display:inline-flex;align-items:center;font-size:14.5px;font-weight:560;border:0;font-family:inherit}
.btn.ink{background:var(--ink);color:#f7f2e8;flex:1;justify-content:center}
.btn.ghost{background:var(--paper);color:var(--ink)}
.note{margin-top:12px;font-size:12.5px;color:var(--muted)}
</style></head><body>
<div class="band"><img src="${O}lounge.webp" alt=""></div>
<div class="top">
  <div class="brand"><img src="${MARK}" alt="">LifeFlow Headquarters</div>
  <nav class="places"><a>Building</a><a class="on">Management</a></nav>
  <div class="meta"><span>Sample data</span><span class="num">Sunday, 9:41 PM</span></div>
</div>
<div class="title"><h1 class="serif">Management</h1><p>27 people. 20 at work; the faded 7 are off until 7 AM.</p></div>
<nav class="sub"><a class="on">People</a><a>Approvals<sup>1</sup></a><a>Work</a><a>Training</a><a>Videos</a></nav>

<svg class="tree">${lines}</svg>
<div class="node" style="left:${MID}px;top:${Y.ceo}px">${avatar('Ali','ali',52,'margin:0 auto;box-shadow:0 0 0 2px var(--paper),0 0 0 3.5px var(--sun)')}<b>You</b><span>CEO</span></div>
<div class="node" style="left:${MID}px;top:${Y.coo}px">${avatar('Maya Lin','dusk',52,'margin:0 auto')}<b>Maya Lin</b><span>COO</span></div>
${cols}

<aside class="sheet">
  <div class="portrait" style="${crop('marketing-working.webp',344,212,720,300,.62)}"><span>In the studio now</span></div>
  <h2 class="serif">Chloe Dubois</h2>
  <div class="role">Chief Marketing Officer</div>
  <dl>
    <dt>Reports to</dt><dd>${avatar('Maya Lin','dusk',22)}Maya Lin, COO</dd>
    <dt>Team</dt><dd><span class="stack">${[['Marcus Hill','dusk'],['Zoe Adams','walnut'],['Jade Morgan','moss'],['Liam Foster','dusk']].map(([n,k])=>avatar(n,k,24,'box-shadow:0 0 0 2px var(--sheet)')).join('')}</span><span style="margin-left:6px">4 people, 2 at work</span></dd>
    <dt>Shift</dt><dd>8 AM to 11 PM, every day</dd>
    <dt>Budget</dt><dd><span class="num">14 of 40 credits this month</span><span class="bar"><i style="width:35%"></i></span></dd>
    <dt style="align-self:start">Working on</dt><dd>‘Study with me’ waits for your yes.</dd>
  </dl>
  <div class="acts"><button class="btn ink">Talk</button><button class="btn ghost">Pause</button></div>
  <div class="note">Pause stops her work at the next safe point. Nothing is lost.</div>
</aside>
</body></html>`;
require('fs').writeFileSync(__dirname + '/management.html', html);
