const { css, O, MARK } = require('./base.cjs');
const { heads, avatar } = require('./roster.cjs');
const crop = (src, w, h, cx, cy, k) => `background-image:url('${O}${src}');background-size:${960*k}px ${640*k}px;background-position:${w/2-cx*k}px ${h/2-cy*k}px;`;

const room = [
  ['COO','9:12','Nothing ships today. One video waits for your yes.', 'lead'],
  ['CFO','9:18','Training spend is 18 of 60 credits this month.'],
  ['CTO','9:20','The sync retry fix is in review.'],
  ['Chief AI Officer','9:31','Training run #14 is at 4,180 of 10,000 steps.'],
  ['CMO','9:36','‘Study with me’ is rendered. Posting waits for your yes.', 'video'],
  ['You','9:39','CTO, tell me when the sync fix lands.', 'you'],
];
const people = [
  { name:'Maya Lin', title:'COO', key:'dusk' },
  ...heads.map(h => ({ name:h.name, title:h.short||h.title, key:h.photo||h.tint, off:h.off })),
];
people[3].hover = false;

const html = `<!doctype html><html><head><meta charset="utf-8"><title>Headquarters</title><style>${css}
.band{position:absolute;left:0;top:0;width:1440px;height:300px;overflow:hidden;background:var(--night)}
.band img{position:absolute;left:330px;top:-104px;width:1110px;height:740px;filter:saturate(.92) contrast(1.02)}
.band:after{content:"";position:absolute;inset:0;background:
  linear-gradient(90deg,rgba(11,15,13,1) 0,rgba(11,15,13,.97) 340px,rgba(11,15,13,.55) 540px,rgba(11,15,13,0) 700px),
  linear-gradient(0deg,rgba(11,15,13,.55) 0,rgba(11,15,13,0) 90px),
  linear-gradient(180deg,rgba(11,15,13,.55) 0,rgba(11,15,13,0) 80px)}
.top{position:absolute;z-index:3;left:56px;right:56px;top:22px;display:flex;align-items:center;color:#f4efe5}
.brand{display:flex;align-items:center;gap:10px;font-weight:560;font-size:15px;letter-spacing:-.005em}
.brand img{width:26px;height:26px}
.places{display:flex;gap:28px;margin-left:56px;font-size:14px}
.places a{color:rgba(244,239,229,.55);text-decoration:none;padding:6px 0}
.places a.on{color:#f4efe5;box-shadow:inset 0 -1.5px 0 #f4efe5}
.meta{margin-left:auto;display:flex;gap:24px;font-size:13px;color:rgba(244,239,229,.6)}
.hello{position:absolute;z-index:3;left:56px;top:92px;width:520px;color:#f4efe5}
.hello h1{font-size:54px;line-height:1.02}
.hello p{margin-top:16px;font-size:15.5px;line-height:1.5;color:rgba(244,239,229,.7)}
.hello p b{color:#f4efe5;font-weight:520}
.portal{position:absolute;z-index:3;left:1232px;top:84px;width:152px;height:176px;border-radius:76px 76px 6px 6px;overflow:hidden;
  background:url('${O}lounge.webp') 50% 60%/auto 210px no-repeat;box-shadow:0 0 0 1px rgba(245,190,100,.55),0 0 0 6px rgba(11,15,13,.35),0 0 60px rgba(245,165,36,.28)}
.portal:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(11,15,13,0) 45%,rgba(11,15,13,.7));}
.portal-label{position:absolute;z-index:4;left:1232px;width:152px;top:218px;text-align:center;color:#f7efe0}
.portal-label .serif{font-size:17px;display:inline-flex;align-items:center;gap:6px}

/* columns */
.col-l{position:absolute;left:56px;top:332px;width:336px}
.col-r{position:absolute;left:1072px;top:332px;width:312px}
.sheet{position:absolute;left:424px;top:252px;width:616px;bottom:0;background:var(--sheet);border-radius:16px 16px 0 0;
  box-shadow:0 30px 80px -20px rgba(40,30,15,.28),0 2px 6px rgba(40,30,15,.06);padding:30px 36px 0}
h2.serif{font-size:23px;line-height:1.1}
.hrow{display:flex;align-items:baseline;justify-content:space-between}
.hrow small{font-size:12.5px;color:var(--muted)}

/* needs you */
.ask{display:flex;gap:22px;margin-top:18px;align-items:flex-end}
.asktitle{font-size:25px;line-height:1.15;margin-top:22px}
.sub{margin-top:6px;color:var(--ink2);font-size:14px}
.thumb{width:112px;height:176px;border-radius:10px;flex:none;position:relative;overflow:hidden}
.thumb .len{position:absolute;left:8px;bottom:8px;font-size:11.5px;color:#fff;background:rgba(10,12,10,.55);padding:1px 6px;border-radius:5px;backdrop-filter:blur(4px)}
.thumb .play{position:absolute;left:50%;top:50%;width:40px;height:40px;margin:-20px;border-radius:50%;background:rgba(255,253,248,.88);display:grid;place-items:center}
dl{display:grid;grid-template-columns:auto 1fr;column-gap:14px;row-gap:9px;font-size:13px;padding-bottom:4px}
dt{color:var(--muted)} dd{color:var(--ink)}
.yes{margin-top:22px;display:flex;align-items:center;gap:6px}
.btn{height:44px;border-radius:11px;padding:0 18px;display:inline-flex;align-items:center;gap:8px;font-size:14.5px;font-weight:560;border:0;font-family:inherit}
.btn.sun{background:var(--sun);color:#1b1305;flex:1;justify-content:center;box-shadow:0 1px 0 rgba(255,255,255,.35) inset,0 6px 16px -6px rgba(200,120,0,.6)}
.btn.ghost{background:transparent;color:var(--ink);padding:0 14px}
.tonight{margin-top:40px}
.tonight h4{font-size:13px;font-weight:560;color:var(--ink2)}
.job{display:grid;grid-template-columns:1fr auto;margin-top:14px;font-size:13.5px}
.job span{color:var(--muted);font-size:12.5px}
.job .bar{grid-column:1/3;height:2px;background:var(--rule);margin-top:7px;position:relative}
.job .bar i{position:absolute;left:0;top:0;bottom:0;background:var(--ink)}

/* room */
.who{font-size:12.5px;color:var(--muted)}
.feed{margin-top:22px}
.msg{display:grid;grid-template-columns:118px 1fr 44px;column-gap:18px;padding:11px 0}
.msg .t{font-size:13px;font-weight:560;color:var(--ink2);padding-top:1px}
.msg .x{font-size:15.5px;line-height:1.48;color:var(--ink)}
.msg .w{font-size:12px;color:var(--faint);text-align:right;padding-top:2px}
.msg.lead .x{font-family:Fraunces,serif;font-weight:600;font-size:21px;line-height:1.25;letter-spacing:-.01em}
.msg.you .t{color:var(--ink)}
.msg.you .x{color:var(--ink2)}
.att{margin-top:10px;display:flex;align-items:center;gap:12px;padding:8px 14px 8px 8px;background:#f6f1e6;border-radius:12px;width:max-content}
.att .tb{width:30px;height:42px;border-radius:6px}
.att b{font-weight:560;font-size:13.5px}
.att span{font-size:12.5px;color:var(--sunInk);margin-left:4px}
.writing{padding:6px 0 0 136px;font-size:13px;color:var(--muted)}
.writing i{display:inline-block;width:4px;height:4px;border-radius:50%;background:var(--muted);margin-right:3px;opacity:.6}
.compose{position:absolute;left:36px;right:36px;bottom:30px}
.field{height:52px;border-radius:14px;background:var(--paper);display:flex;align-items:center;padding:0 6px 0 18px;color:var(--muted);font-size:15px}
.field .btn{margin-left:auto;height:40px;background:var(--ink);color:#f7f2e8;font-size:14px}
.one{margin-top:12px;font-size:12.5px;color:var(--muted)}
.one a{color:var(--ink2);text-decoration:none;margin-left:10px}

/* people */
.ppl{margin-top:18px}
.p{display:flex;align-items:center;gap:12px;height:33px}
.p .n{font-size:14px;font-weight:520}
.p .r{font-size:12.5px;color:var(--muted);margin-left:2px}
.p.off .av,.p.off .mono{filter:grayscale(1);opacity:.45}
.p.off .n{color:var(--muted)}
.p .talk{margin-left:auto;font-size:12.5px;color:var(--ink);background:var(--sheet);padding:4px 10px;border-radius:8px;box-shadow:0 1px 3px rgba(40,30,15,.12)}
.p.hov{margin:0 -10px;padding:0 10px;background:rgba(255,253,248,.7);border-radius:10px}
.legend{margin-top:8px;font-size:12px;color:var(--muted)}
.vids{display:flex;gap:12px;margin-top:12px}
.v{width:96px}
.v .vt{height:104px;border-radius:9px;position:relative}
.v .vt em{position:absolute;left:6px;bottom:6px;font-style:normal;font-size:11px;color:#fff;background:rgba(10,12,10,.55);padding:0 5px;border-radius:4px}
.v b{display:block;font-size:12.5px;font-weight:520;margin-top:7px;white-space:nowrap}
.v span{font-size:11.5px;color:var(--muted)}
.v span.w{color:var(--sunInk)}
.vh{margin-top:24px}
</style></head><body>

<div class="band"><img src="${O}penthouse.webp" alt=""></div>
<div class="top">
  <div class="brand"><img src="${MARK}" alt="">LifeFlow Headquarters</div>
  <nav class="places"><a class="on">Building</a><a>Management</a></nav>
  <div class="meta"><span>Sample data</span><span class="num">Sunday, 9:41 PM</span></div>
</div>
<div class="hello">
  <h1 class="serif">Good evening, Ali.</h1>
  <p>Since 6 PM: <b>two fixes merged</b>, a video finished rendering, and training ran <b>1,240 steps</b>. Nothing broke, and 20 of 27 people are at work.</p>
</div>
<div class="portal"></div>
<div class="portal-label"><span class="serif">Management <svg width="13" height="13" viewBox="0 0 13 13"><path d="M2 6.5h8M7 3l3.5 3.5L7 10" stroke="#f7efe0" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></span></div>

<section class="col-l">
  <div class="hrow"><h2 class="serif">Needs you</h2><small>1 decision</small></div>
  <h3 class="serif asktitle">Post \u2018Study with me\u2019</h3>
  <div class="sub">To TikTok and Instagram, tonight at 10.</div>
  <div class="ask">
    <div class="thumb" style="${crop('marketing-working.webp',112,176,690,300,.55)}">
      <div class="play"><svg width="14" height="14" viewBox="0 0 14 14"><path d="M4 2.5v9l7.5-4.5z" fill="#191c19"/></svg></div>
      <span class="len num">Watch \u00b7 0:42</span></div>
    <div>
      <dl><dt>From</dt><dd>CMO</dd><dt>Cost</dt><dd>Free</dd><dt>Risk</dt><dd>Low</dd><dt>Way back</dt><dd>Take it down any time</dd></dl>
    </div>
  </div>
  <div class="yes"><button class="btn sun">Yes, post it</button><button class="btn ghost">Send changes</button></div>

  <div class="tonight">
    <h4>Working tonight</h4>
    <div class="job"><div>Sync retry fix</div><span>CTO · in review</span></div>
    <div class="job"><div>Training run #14</div><span class="num">4,180 of 10,000</span><div class="bar"><i style="width:41.8%"></i></div></div>
    <div class="job"><div>Campus partner list</div><span class="num">CMO · 12 of 30 schools</span></div>
  </div>
</section>

<section class="sheet">
  <div class="hrow"><h2 class="serif">The room</h2><span class="who">COO, CFO, CTO, Chief AI Officer, CMO and you · 4 away</span></div>
  <div class="feed">
  ${room.map(([t,w,x,k]) => `<div class="msg ${k||''}"><div class="t">${t}</div><div class="x">${x}${k==='video'?`<div class="att"><div class="tb" style="${crop('marketing-working.webp',30,42,700,300,.15)}"></div><b>Study with me</b><span class="num">0:42 · waiting for you</span></div>`:''}</div><div class="w num">${w}</div></div>`).join('')}
  <div class="writing"><i></i><i></i><i></i> CTO is writing</div>
  </div>
  <div class="compose">
    <div class="field">Write to the room<button class="btn">Send</button></div>
    <div class="one">Talk to one instead<a>COO</a><a>CFO</a><a>CTO</a><a>Chief AI Officer</a><a>CMO</a><a>4 more</a></div>
  </div>
</section>

<section class="col-r">
  <div class="hrow"><h2 class="serif">Your people</h2><small>Faded: off until 7 AM</small></div>
  <div class="ppl">
  ${people.map((p,i)=>`<div class="p ${p.off?'off':''} ${i===5?'hov':''}">${avatar(p.name,p.key,28)}<span class="n">${p.name}</span><span class="r">${p.title}</span>${i===5?'<span class="talk">Talk</span>':''}</div>`).join('')}
  </div>
  <div class="vh"><h4 style="font-size:13px;font-weight:560;color:var(--ink2)">Latest videos</h4></div>
  <div class="vids">
    <div class="v"><div class="vt" style="${crop('marketing-working.webp',96,104,690,290,.4)}"><em class="num">0:42</em></div><b>Study with me</b><span class="w">Waits for you</span></div>
    <div class="v"><div class="vt" style="${crop('support-asleep.webp',96,104,560,330,.36)}"><em class="num">0:31</em></div><b>Night routine</b><span>Posted Thursday</span></div>
    <div class="v"><div class="vt" style="${crop('designer-working.webp',96,104,620,270,.38)}"><em class="num">0:10</em></div><b>Canvas in 10 s</b><span>Draft</span></div>
  </div>
</section>
</body></html>`;
require('fs').writeFileSync(__dirname + '/front-door.html', html);
