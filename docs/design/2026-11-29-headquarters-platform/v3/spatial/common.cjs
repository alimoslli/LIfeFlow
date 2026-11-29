// LifeFlow Headquarters, direction "Spatial HQ": shared look, people and helpers. Pictures only.
const O = 'file:///workspace/LIfeFlow/public/hq/office/';
const FONTS = 'file:///workspace/LIfeFlow/docs/design/2026-11-29-headquarters-platform/fonts/';
const MARK = 'file:///workspace/LIfeFlow/public/brand/lifeflow-mark-transparent-512.png';

// Room pictures (960x640) and where the face sits in each: [cx, cy, crop size].
const IMG = {
  penthouse: { src: O + 'penthouse.webp', w: 1440, h: 960, face: [700, 335, 330] },
  sofia: { src: O + 'ailab-working.webp', w: 960, h: 640, face: [645, 262, 215] },
  cfo: { src: O + 'assistant-working.webp', w: 960, h: 640, face: [609, 170, 210] },
  cmo: { src: O + 'marketing-working.webp', w: 960, h: 640, face: [650, 282, 175] },
  rosa: { src: O + 'support-working.webp', w: 960, h: 640, face: [688, 228, 170] },
  nina: { src: O + 'designer-working.webp', w: 960, h: 640, face: [576, 238, 150] },
  sam: { src: O + 'developer-working.webp', w: 960, h: 640, face: [588, 248, 165] },
  daniel: { src: O + 'qa-working.webp', w: 960, h: 640, face: [664, 276, 140] },
};

// A circle photo cut from a room picture.
function face(key, d, extra = '') {
  const i = IMG[key];
  const [cx, cy, s] = i.face;
  const k = d / s;
  return `<span class="face ${extra}" style="width:${d}px;height:${d}px;background-image:url(${i.src});background-size:${(i.w * k).toFixed(1)}px ${(i.h * k).toFixed(1)}px;background-position:${(-(cx - s / 2) * k).toFixed(1)}px ${(-(cy - s / 2) * k).toFixed(1)}px"></span>`;
}
function initials(name, d, extra = '') {
  const t = name
    .split(' ')
    .map((w) => w[0])
    .join('');
  return `<span class="face ini ${extra}" style="width:${d}px;height:${d}px;font-size:${Math.round(d * 0.36)}px">${t}</span>`;
}
const avatar = (p, d, extra) => (p.photo ? face(p.photo, d, extra) : initials(p.name, d, extra));

const css = `
@font-face{font-family:Fraunces;src:url(${FONTS}fraunces-latin-600-normal.woff2) format('woff2');font-weight:600}
@font-face{font-family:Geist;src:url(${FONTS}geist-latin.woff2) format('woff2');font-weight:100 900}
:root{
  --night:#0c100e;       /* the building at night: green-black from the art's shadows */
  --room:#141a16;        /* inside a lit room */
  --text:#f1ebdf;        /* warm paper */
  --muted:#a39b8b;
  --faint:#6b665b;
  --line:rgba(241,235,223,.1);
  --sun:#f5a524;         /* the one accent, from the app's sun: only for what needs you */
  --sun-ink:#1d1405;
}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1440px;height:900px;overflow:hidden}
body{background:var(--night);color:var(--text);font-family:Geist,system-ui,sans-serif;font-size:15px;line-height:1.45;-webkit-font-smoothing:antialiased}
.serif{font-family:Fraunces,Georgia,serif;font-weight:600;letter-spacing:-.012em}
.muted{color:var(--muted)} .faint{color:var(--faint)}
img{display:block}
.face{display:inline-block;flex:none;border-radius:50%;background-repeat:no-repeat;background-color:#2a2a22;box-shadow:inset 0 0 0 1px rgba(255,240,215,.08)}
.face.ini{display:inline-flex;align-items:center;justify-content:center;background:#262920;color:#cfc6b4;font-family:Fraunces,Georgia,serif;font-weight:600;letter-spacing:.01em}

/* top bar: the same on every screen */
.top{position:absolute;z-index:50;left:40px;right:40px;top:0;height:68px;display:flex;align-items:center}
.brand{display:flex;align-items:center;gap:11px}
.brand img{width:28px;height:28px;image-rendering:pixelated}
.brand span{font-size:18px}
.nav{display:flex;gap:28px;margin-left:56px;font-size:14.5px}
.nav a{color:var(--muted);text-decoration:none;position:relative}
.nav a.on{color:var(--text)}
.nav a.on::after{content:"";position:absolute;left:0;right:0;bottom:-8px;height:1.5px;background:var(--text);border-radius:2px}
.me{margin-left:auto;display:flex;align-items:center;gap:14px;font-size:13px;color:var(--muted)}
.me b{color:var(--text);font-weight:500}
.sample{color:var(--faint);font-size:12px;margin-right:10px}

.btn{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 18px;border-radius:999px;font:500 14px Geist,sans-serif;border:0;white-space:nowrap;color:var(--text);background:rgba(241,235,223,.08)}
.btn.sun{background:var(--sun);color:var(--sun-ink);font-weight:600}
.btn.paper{background:var(--text);color:#151510;font-weight:600}
.btn.ghost{background:transparent;padding:0 10px;color:var(--muted)}
.play{width:0;height:0;border-left:8px solid currentColor;border-top:5px solid transparent;border-bottom:5px solid transparent}
`;

function top(on, right) {
  return `<header class="top">
  <div class="brand"><img src="${MARK}" alt=""><span class="serif">Headquarters</span></div>
  <nav class="nav"><a class="${on === 'building' ? 'on' : ''}">Building</a><a class="${on === 'management' ? 'on' : ''}">Management</a></nav>
  <div class="me">${right || ''}</div>
</header>`;
}

// The company. photo = a key in IMG, else initials.
const CEO = { name: 'You', title: 'CEO', photo: 'penthouse' };
const COO = { name: 'Maya Lin', title: 'COO', long: 'Chief Operating Officer' };
const HEADS = [
  { key: 'cfo', name: 'Victor Hale', title: 'CFO', long: 'Chief Financial Officer', photo: 'cfo', team: [['Ruth Kim', 'Finance and Pricing Analyst']] },
  {
    key: 'cpo',
    name: 'Owen Park',
    title: 'Chief Product Officer',
    team: [
      ['Nina Brooks', 'Product Designer', 'nina'],
      ['Ethan Ross', 'UX Research Manager'],
    ],
  },
  {
    key: 'cto',
    name: 'Priya Shah',
    title: 'CTO',
    long: 'Chief Technology Officer',
    team: [
      ['Sam Ortiz', 'Code Reviewer', 'sam'],
      ['Leo Chen', 'Site Reliability Engineer'],
      ['Ava Kim', 'Data Engineer'],
      ['Ben Carter', 'Release Manager'],
    ],
  },
  {
    key: 'qa',
    name: 'Grace Moreno',
    title: 'Quality and Security Manager',
    team: [
      ['Tara Nguyen', 'QA Tester'],
      ['Daniel Ross', 'Security and Privacy Manager', 'daniel'],
      ['Hannah Wolfe', 'Compliance Tracker'],
    ],
  },
  {
    key: 'ai',
    name: 'Kenji Mori',
    title: 'Chief AI Officer',
    team: [
      ['Sofia Alvarez', 'Situation Writer', 'sofia'],
      ['Ezra Lane', 'Skyling Quality Manager'],
      ['Mina Patel', 'Answer Grader'],
    ],
  },
  {
    key: 'cmo',
    name: 'Chloe Dubois',
    title: 'CMO',
    long: 'Chief Marketing Officer',
    photo: 'cmo',
    team: [
      ['Marcus Hill', 'Video Producer'],
      ['Zoe Adams', 'Community Manager'],
      ['Jade Morgan', 'Campus Partnerships Manager'],
      ['Liam Foster', 'Growth Analyst'],
    ],
  },
  { key: 'cx', name: 'Rosa Delgado', title: 'Customer Feedback Manager', photo: 'rosa', team: [['Noah Price', 'Support Agent']] },
  { key: 'research', name: 'Aaron Blake', title: 'Head of Research', team: [] },
];

function page(title, body, extraCss = '') {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><style>${css}${extraCss}</style></head><body>${body}</body></html>`;
}

module.exports = { O, MARK, IMG, face, initials, avatar, css, top, page, CEO, COO, HEADS };
