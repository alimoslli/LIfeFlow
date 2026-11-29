// Front door: the corridor of department rooms, with the meeting room lit at the end.
const { O, IMG, face, css, top, page } = require('./common.cjs');

// near -> far on each wall. pos = object-position x for the person in a narrow door.
const LEFT = [
  { id: 'cto', title: 'CTO', status: 'Sync retry fix, in review', img: 'developer-working', pos: '61%' },
  { id: 'cpo', title: 'Chief Product Officer', status: 'Student price page', img: 'designer-working', pos: '60%' },
  { id: 'cfo', title: 'CFO', status: '18 of 60 credits', img: 'assistant-working', pos: '64%' },
  { id: 'qa', title: 'Quality and Security', status: 'Asleep till 8', img: 'qa-asleep', pos: '20%', asleep: true },
];
const RIGHT = [
  { id: 'cmo', title: 'CMO', status: '1 video waits for you', img: 'marketing-working', pos: '68%', needs: true },
  { id: 'ai', title: 'Chief AI Officer', status: 'Run #14 at 42%', img: 'ailab-working', pos: '67%' },
  { id: 'cx', title: 'Customer Feedback', status: '3 new reports', img: 'support-working', pos: '72%' },
  { id: 'research', title: 'Head of Research', status: 'Asleep till 9', img: 'researcher-asleep', pos: '92%', asleep: true },
];

const door = (d) => `<div class="door ${d.id === 'cto' ? 'hover' : ''} ${d.asleep ? 'asleep' : ''} ${d.needs ? 'needs' : ''}" data-id="${d.id}">
  <img src="${O}${d.img}.webp" style="object-position:${d.pos} 60%" alt="">
</div>`;
const label = (d) => `<div class="plate ${d.asleep ? 'asleep' : ''} ${d.needs ? 'needs' : ''}" data-for="${d.id}"><b>${d.title}</b><span>${d.status}</span></div>`;

const msgs = [
  ['COO', 'Nothing ships today. One video waits for your yes.', '11:31'],
  ['CTO', 'The sync retry fix is in review.', '11:33'],
  ['CFO', 'Training spend is 18 of 60 credits this month.', '11:36'],
  ['Chief AI Officer', 'Training run #14 is at 4,180 of 10,000 steps.', '11:38'],
  ['You', 'Good. Let it run overnight.', '11:39'],
  ['CMO', '‘Study with me’ is rendered. It needs your yes.', '11:40'],
];

const extra = `
.stage{position:absolute;inset:0;perspective:1100px;perspective-origin:50% 45%;overflow:hidden}
/* the space: a dark hall, light spilling from the meeting room onto the floor */
.hall{position:absolute;inset:0;background:
  radial-gradient(60% 42% at 50% 100%, rgba(232,176,92,.20), transparent 70%),
  radial-gradient(38% 50% at 50% 46%, rgba(120,150,90,.16), transparent 70%),
  linear-gradient(#0a0d0c 0, #0c100e 60%, #15130e 100%)}
.floorline{position:absolute;left:0;right:0;top:0;height:900px;pointer-events:none}
.floor{position:absolute;inset:0;clip-path:polygon(0 690px,var(--fl) var(--fy),var(--fr) var(--fy),1440px 690px,1440px 900px,0 900px);
  background:radial-gradient(70% 60% at 50% 100%,rgba(226,168,86,.16),transparent 70%),linear-gradient(180deg,#17120d 0,#1e1710 40%,#130f0b 100%)}
.floor::after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg,rgba(0,0,0,.0) 0 46px,rgba(0,0,0,.18) 46px 48px);opacity:.5}
.wall{position:absolute;top:118px;height:572px;width:560px;display:flex;align-items:flex-end;gap:30px;padding:0 0 0 20px;transform-style:preserve-3d}
.wall::before{content:"";position:absolute;inset:0;
  background:
    radial-gradient(60px 120px at 98px 60px, rgba(240,190,120,.10), transparent 70%),
    repeating-linear-gradient(90deg, rgba(0,0,0,0) 0 84px, rgba(0,0,0,.22) 84px 86px),
    linear-gradient(90deg,#0e0b08 0%,#1d160f 55%,#2a2016 100%)}
.wall::after{content:"";position:absolute;left:0;right:0;bottom:0;height:46px;background:linear-gradient(90deg,#0b0907,#1a130d);box-shadow:0 -1px 0 rgba(214,170,110,.25)}
.wall.l{left:0;transform-origin:0 50%;transform:rotateY(60deg)}
.wall.r{right:0;transform-origin:100% 50%;transform:rotateY(-60deg);flex-direction:row-reverse;padding:0 20px 0 0}
.wall.r::before{background:
    repeating-linear-gradient(90deg, rgba(0,0,0,0) 0 84px, rgba(0,0,0,.22) 84px 86px),
    linear-gradient(270deg,#0e0b08 0%,#1d160f 55%,#2a2016 100%)}
.wall.r::after{background:linear-gradient(270deg,#0b0907,#1a130d)}
.door{position:relative;z-index:1;flex:none;width:112px;height:392px;margin-bottom:46px;border-radius:56px 56px 2px 2px;overflow:hidden;
  box-shadow:0 0 0 5px #3a2a1b, 0 0 0 6px rgba(214,170,110,.4), 0 0 50px 6px rgba(240,180,100,.10)}
.door img{width:100%;height:100%;object-fit:cover;filter:saturate(1.02) brightness(.95)}
.door::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0) 55%,rgba(0,0,0,.35))}
.door.hover{box-shadow:0 0 0 5px #4a3522, 0 0 0 6px rgba(241,235,223,.75), 0 0 60px 10px rgba(240,190,120,.18)}
.door.asleep img{filter:brightness(.42) saturate(.6)}
.door.needs{box-shadow:0 0 0 5px #3a2a1b, 0 0 0 7px var(--sun), 0 0 60px 8px rgba(245,165,36,.35)}

/* flat name plates, placed under each door after layout */
.plate{position:absolute;z-index:5;text-align:center;transform:translateX(-50%);display:flex;flex-direction:column;gap:2px;line-height:1.25}
.plate b{font-weight:500;color:var(--text);font-size:13.5px}
.plate span{font-size:12px;color:var(--muted)}
.plate.asleep b{color:var(--muted)} .plate.asleep span{color:var(--faint)}
.plate.needs span{color:var(--sun)}
.knock{position:absolute;z-index:6;transform:translateY(-100%);display:flex;align-items:center;gap:8px;height:34px;padding:0 14px;border-radius:999px;
  background:rgba(14,17,15,.82);backdrop-filter:blur(10px);font-size:13px;color:var(--text);box-shadow:0 8px 30px rgba(0,0,0,.45), inset 0 0 0 1px rgba(241,235,223,.12)}
.knock i{width:22px;height:22px;border-radius:50%;background:var(--text);display:inline-flex;align-items:center;justify-content:center}
.knock i::before{content:"";width:9px;height:9px;border-radius:50%;border:2px solid #151510;border-right-color:transparent;transform:rotate(45deg)}

/* the meeting room at the end of the hall */
.room{position:absolute;z-index:10;left:444px;top:80px;width:552px;height:806px;border-radius:276px 276px 22px 22px / 220px 220px 22px 22px;overflow:hidden;background:var(--room);
  box-shadow:0 0 0 7px #2a1f16, 0 0 0 8px rgba(214,170,110,.42), 0 0 140px 20px rgba(226,168,86,.16), 0 40px 120px rgba(0,0,0,.6)}
.room .art{position:absolute;left:0;top:0;width:100%;height:372px;object-fit:cover;object-position:50% 72%}
.room .fade{position:absolute;left:0;right:0;top:150px;height:224px;background:linear-gradient(180deg,rgba(20,26,22,0),rgba(20,26,22,.86) 62%,var(--room))}
.room .in{position:absolute;left:34px;right:34px;top:262px;bottom:26px;display:flex;flex-direction:column}
.room h1{font-size:34px;line-height:1.05}
.room .who{margin-top:8px;font-size:13px;color:var(--muted)}
.live{display:inline-block;width:6px;height:6px;border-radius:50%;background:#8fc77e;margin-right:8px;vertical-align:1px;box-shadow:0 0 0 3px rgba(143,199,126,.16)}
.log{margin-top:22px;display:grid;grid-template-columns:104px 1fr;column-gap:16px;row-gap:10px;font-size:14.5px}
.log .t{color:var(--muted);font-size:13px;text-align:right;padding-top:1.5px;white-space:nowrap}
.log .m{color:var(--text)}
.log .t.you{color:var(--text)} .log .m.you{color:var(--muted)}
.card{grid-column:1 / -1;margin:8px 0 0 0;display:flex;gap:16px;padding:14px;border-radius:16px;background:rgba(241,235,223,.05);box-shadow:inset 0 0 0 1px rgba(245,165,36,.28)}
.thumb{position:relative;flex:none;width:68px;height:104px;border-radius:10px;overflow:hidden}
.thumb img{width:100%;height:100%;object-fit:cover;object-position:68% 50%}
.thumb .p{position:absolute;left:50%;top:50%;width:28px;height:28px;margin:-14px 0 0 -14px;border-radius:50%;background:rgba(10,10,8,.55);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;color:#fff}
.thumb .p .play{margin-left:2px}
.thumb small{position:absolute;right:5px;bottom:4px;font-size:10.5px;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.7)}
.card .k{font-size:12.5px;color:var(--sun)}
.card h3{font-size:19px;line-height:1.2;margin-top:2px}
.card p{font-size:13px;color:var(--muted);margin-top:2px}
.card .acts{display:flex;gap:6px;margin-top:12px}
.card .btn{height:34px;padding:0 14px;font-size:13.5px}
.card .btn.ghost{padding:0 8px}
.writing{margin:16px 0 0 120px;font-size:13px;color:var(--faint)}
.compose{margin-top:auto;display:flex;align-items:center;gap:12px;height:52px;padding:0 8px 0 10px;border-radius:999px;background:rgba(241,235,223,.06);box-shadow:inset 0 0 0 1px rgba(241,235,223,.08)}
.compose .ph{flex:1;color:var(--faint);font-size:14.5px}
.compose .btn{height:36px;padding:0 16px;font-size:13.5px}
.hint{position:absolute;z-index:6;left:40px;bottom:30px;font-size:12.5px;color:var(--faint);max-width:300px;line-height:1.5}
.hint b{color:var(--muted);font-weight:500}
.tonight{position:absolute;z-index:6;right:40px;bottom:30px;text-align:right;font-size:12.5px;color:var(--faint);line-height:1.5}
`;

const right = `<span class="sample">Sample data</span><span>Sunday, 11:42 PM</span>${face('penthouse', 32)}<span><b>You</b>, in since 9:38</span>`;

const body = `
${top('building', right)}
<div class="stage">
  <div class="hall"></div>
  <div class="floor"></div>
  <div class="wall l">${LEFT.map(door).join('')}</div>
  <div class="wall r">${RIGHT.map(door).join('')}</div>
</div>
${[...LEFT, ...RIGHT].map(label).join('')}
<div class="knock" data-at="cto">Knock for a private 1:1 with the CTO</div>

<section class="room">
  <img class="art" src="${O}lounge.webp" alt="">
  <div class="fade"></div>
  <div class="in">
    <h1 class="serif">The meeting room</h1>
    <div class="who"><span class="live"></span>COO, CTO, CFO, Chief AI Officer, CMO and you</div>
    <div class="log">
      ${msgs
        .map(
          ([t, m], i) => `<div class="t ${t === 'You' ? 'you' : ''}">${t}</div><div class="m ${t === 'You' ? 'you' : ''}">${m}</div>` +
            (i === msgs.length - 1
              ? `<div class="card">
        <div class="thumb"><img src="${O}marketing-working.webp" alt=""><span class="p"><i class="play"></i></span><small>0:42</small></div>
        <div>
          <div class="k">Needs your yes</div>
          <h3 class="serif">Post ‘Study with me’</h3>
          <p>TikTok and Reels, Monday at 7:30 PM</p>
          <div class="acts"><span class="btn sun">Yes, post it</span><span class="btn">Send changes</span><span class="btn ghost"><i class="play"></i>Watch</span></div>
        </div>
      </div>`
              : ''),
        )
        .join('')}
    </div>
    <div class="writing">CTO is writing…</div>
    <div class="compose">${face('penthouse', 34)}<span class="ph">Write to the room</span><span class="btn paper">Send</span></div>
  </div>
</section>

<div class="hint"><b>Every door is a team.</b> Walk in to see who works there, or knock for a private 1:1.</div>
<div class="tonight">6 rooms lit, 2 asleep<br>Training finishes around 6 AM</div>

<script>
  // Place each flat plate under its door's projected box.
  for (const p of document.querySelectorAll('.plate')) {
    const d = document.querySelector('.door[data-id="' + p.dataset.for + '"]').getBoundingClientRect();
    p.style.left = (d.left + d.width / 2) + 'px';
    p.style.top = (d.bottom + 16) + 'px';
    p.style.width = Math.min(150, d.width + 22) + 'px';
  }
  const wl = document.querySelector('.wall.l').getBoundingClientRect(), wr = document.querySelector('.wall.r').getBoundingClientRect();
  const fl = document.querySelector('.floor');
  fl.style.setProperty('--fl', wl.right + 'px'); fl.style.setProperty('--fr', wr.left + 'px');
  fl.style.setProperty('--fy', (405 + (690 - 405) * (wl.height ? (document.querySelector('.door[data-id=qa]').getBoundingClientRect().height / 392) : 1)) + 'px');
  const k = document.querySelector('.knock');
  const d = document.querySelector('.door[data-id="' + k.dataset.at + '"]').getBoundingClientRect();
  k.style.left = (d.left + 4) + 'px';
  k.style.top = (d.top - 26) + 'px';
</script>`;

module.exports = { html: page('Headquarters: the building', body, extra), LEFT, RIGHT, extra, door, label };
