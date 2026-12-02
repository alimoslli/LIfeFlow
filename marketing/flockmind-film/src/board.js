// Storyboard stills: frame i draws shot i of the full film at its key moment, with the same engine as the film.
'use strict';
// ---------------------------------------------------------------- the day's chats (10 working, 2 napping later)
const CH = [
  { id: 'api', kind: 'cardinal', name: 'API', short: 'Fixing sign-in', c: '#a3201f', app: 'Claude Code' },
  { id: 'mkt', kind: 'penguin', name: 'Marketing', short: 'Drafting posts', c: '#3d5a80', app: 'Codex' },
  { id: 'web', kind: 'owl', name: 'Web', short: 'Writing tests', c: '#6b4f35', app: 'Gemini CLI' },
  { id: 'search', kind: 'parrot', name: 'Search', short: 'Writing code', c: '#2f7a3e', app: 'Cursor' },
  { id: 'billing', kind: 'turkey', name: 'Billing', short: 'Writing the plan', c: '#a0602b', app: 'Claude Code' },
  { id: 'infra', kind: 'crow', name: 'Infra', short: 'Checking the build', c: '#3b4160', app: 'Gemini CLI' },
  { id: 'mobile', kind: 'bluejay', name: 'Mobile', short: 'Thinking', c: '#2f5fae', app: 'Codex' },
  { id: 'docs', kind: 'robin', name: 'Docs', short: 'Reading a web page', c: '#7d6247', app: 'Claude Code' },
  { id: 'design', kind: 'flamingo', name: 'Design', short: 'Writing code', c: '#c2557e', app: 'Cursor' },
  { id: 'data', kind: 'kiwi', name: 'Data', short: 'Writing code', c: '#6e5238', app: 'Codex' },
];
const HOME = 'ufo';
const ASK = 'Which launch date should the posts use: Friday or Monday?';
// ---------------------------------------------------------------- the desktop's windows (ten agent sessions)
const L = (s) => ({ at: -1, segs: s });
const W_ = {
  design: editorWin('design', 40, 50, 400, 300, 'app — Cursor', -1, 0.95, { askAt: -1, ask: 'Match the new icon set', typeRate: 99, steps: [[-1, 'Editing icons.tsx'], [-1, 'Writing code', true]] }),
  search: editorWin('search', 430, 60, 680, 290, 'search — Cursor', -1, 0.94, { askAt: -1, ask: 'Add fuzzy matching to search', typeRate: 99, steps: [[-1, 'Reading src/search/index.ts'], [-1, 'Editing score.ts'], [-1, 'Writing code', true]] }),
  billing: termWin('billing', 40, 380, 450, 190, 'billing — claude', -1, 0.95, [L([p_('~/acme/billing '), pr_('❯ '), tx_('claude "plan the invoice export"')]), L([tl_('● '), tx_('Task: read the invoice tables')]), L([tl_('● '), tx_('Task: check the PDF library')]), L([tl_('● '), tx_('Writing the plan')])]),
  infra: termWin('infra', 60, 590, 440, 170, 'infra — gemini', -1, 0.96, [L([p_('~/acme/infra '), pr_('❯ '), tx_('gemini -i "why is the build slow?"')]), L([['✦ ', '#8ab4ff'], tx_('Checking the build')]), { at: -1, spin: 'Running npm run build', segs: [] }]),
  mobile: termWin('mobile', 520, 380, 460, 170, 'mobile — codex', -1, 0.95, [L([p_('~/acme/mobile '), pr_('❯ '), tx_('codex "add offline mode"')]), L([dm_('• '), tx_('Thinking')])]),
  docs: termWin('docs', 530, 570, 450, 170, 'docs — claude', -1, 0.96, [L([p_('~/acme/docs '), pr_('❯ '), tx_('claude "update the API guide"')]), L([tl_('● '), tx_('Fetch developer.example.com/api')])]),
  data: termWin('data', 520, 760, 460, 160, 'data — codex', -1, 0.95, [L([p_('~/acme/data '), pr_('❯ '), tx_('codex "dedupe the user import"')]), L([dm_('• '), tx_('Edited scripts/import.py')])]),
  api: termWin('api', 998, 372, 520, 182, 'api — claude', -1, 0.97, [L([p_('~/acme/api '), pr_('❯ '), tx_('claude "fix the sign-in redirect loop"')]), L([tl_('● '), tx_('Read src/auth/session.ts')]), L([tl_('● '), tx_('Found it: /login sent people back to /login')]), L([tl_('● '), tx_('Update src/auth/session.ts '), ok_('+6 −2')]), { at: -1, spin: 'Running tests', segs: [] }]),
  mkt: termWin('mkt', 1008, 540, 512, 200, 'site — codex', -1, 0.985, [L([p_('~/acme/site '), pr_('❯ '), tx_('codex "draft three launch posts"')]), L([dm_('• '), tx_('Read docs/launch.md')]), L([dm_('• '), tx_('Drafted posts for TikTok, Instagram and X')]), L([]), { at: -1, segs: [['Which launch date should the posts use:', TC.ask, 700]], bar: TC.bar }, { at: -1, segs: [['Friday or Monday?', TC.ask, 700]], bar: TC.bar }, { at: -1, segs: [pr_('› ')], caret: TC.txt }]),
  web: termWin('web', 1000, 720, 518, 190, 'web — gemini', -1, 0.955, [L([p_('~/acme/web '), pr_('❯ '), tx_('gemini -i "write tests for the cart"')]), L([['✦ ', '#8ab4ff'], tx_('Reading src/cart/Cart.tsx')]), L([['✦ ', '#8ab4ff'], tx_('Writing tests/cart.test.tsx')]), { at: -1, spin: 'Running 12 tests', segs: [] }]),
};
const ORDER_ALL = ['design', 'search', 'billing', 'infra', 'mobile', 'docs', 'data', 'api', 'web', 'mkt'];

// ---------------------------------------------------------------- the "+N" chip, the nest and the egg (built from the Flockmind chat's description)
function plusChip(G, n) {
  if (n <= 0) return;
  const Zh = cam.Z * HS, x = sx(G.x0W + 12 * HS), y = sy(PERCH_Y) - 16 * Zh, s = `+${n}`;
  g.save(); g.font = `800 ${10 * Zh}px Inter`; const w = g.measureText(s).width + 10 * Zh, h = 15 * Zh;
  g.fillStyle = '#2a2433'; rrect(x - w / 2, y - h / 2, w, h, h / 2); g.fill(); g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = Math.max(1, Zh * 0.5); g.stroke();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y + 0.5 * Zh); g.restore();
}
function eggSprite(cx, cy, U) { // the app's own egg, cropped from birdSvg (fineEgg at x 27..32, y 22..27.5)
  const im = birdImage('chicken', 'still', 1, 0, 0, U, [27, 22, 5, 5.5]); if (!im) return;
  g.save(); g.imageSmoothingEnabled = false; g.drawImage(im, Math.round(cx - 2.5 * U), Math.round(cy - 2.75 * U)); g.restore();
}
function nestAt(G, eggs, done, o = {}) {
  const Zh = cam.Z * HS, U = 1.6 * Zh, hxC = G.hxW + 12 * 2 * HS, topY = PERCH_Y + 24 * 2 * HS; // under the home
  const x = sx(hxC + (o.dx ?? 0)), y0 = sy(topY), y = y0 + 12 * Zh;
  g.save(); g.imageSmoothingEnabled = false;
  g.fillStyle = '#c9a46e'; g.fillRect(Math.round(x - 0.75 * Zh), y0, Math.round(1.5 * Zh), y - y0); // the short rope
  const w = 34 * Zh, h = 12 * Zh;
  for (let k = 0; k < Math.min(5, eggs); k++) eggSprite(x + (k - (Math.min(5, eggs) - 1) / 2) * 6 * Zh, y + 2 * Zh, U);
  // the woven twig cup
  g.fillStyle = '#2a2433'; rrect(x - w / 2 - Zh, y + 2 * Zh, w + 2 * Zh, h + Zh, h / 2); g.fill();
  g.fillStyle = '#8f6438'; rrect(x - w / 2, y + 3 * Zh, w, h - Zh, h / 2); g.fill();
  for (let r = 0; r < 3; r++) for (let k = 0; k < 9; k++) { g.fillStyle = (k + r) % 2 ? '#a8783f' : '#6d4a2a'; g.fillRect(Math.round(x - w / 2 + 2 * Zh + k * 3.4 * Zh + (r % 2) * 1.6 * Zh), Math.round(y + 4.5 * Zh + r * 3 * Zh), Math.round(2.4 * Zh), Math.round(1.2 * Zh)); }
  // the dark "N done" badge
  const s = `${done} done`; g.font = `800 ${8.5 * Zh}px Inter`; const bw = g.measureText(s).width + 10 * Zh, bh = 13 * Zh, by = y + h + 6 * Zh;
  g.fillStyle = '#2a2433'; rrect(x - bw / 2, by, bw, bh, bh / 2); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, by + bh / 2 + 0.3 * Zh);
  g.restore();
  return { x, y };
}

// ---------------------------------------------------------------- a desktop state
function desk(o) {
  const par = { x: cam.cx, y: cam.cy };
  return {
    back: () => { wallpaper(par); for (const id of o.wins ?? ORDER_ALL) windowFrame({ ...W_[id], alpha: 1, scale: 1, active: id === (o.active ?? 'mkt') }, par); menuBar(par, o.app ?? 'Terminal'); },
    front: () => {
      const len = o.perchLen ?? 300, G = homeGeo(o.home ?? HOME, len);
      if (o.nest) nestAt(G, o.nest[0], o.nest[1]);
      perchScene({ home: o.home ?? HOME, perchLen: len, working: o.working ?? true, needs: !!o.needs, n: o.n ?? (o.birds ?? []).length, birds: o.birds ?? [], hover: o.hover, battery: o.battery, sign: o.sign });
      if (o.chip) plusChip(G, o.chip);
      o.after?.(G);
    },
  };
}
const perched = (ids, over = {}) => ids.map((id, i) => ({ ...CH.find((c) => c.id === id), slot: ids.length - 1 - i, mood: 'working', dt: i * 0.37, ...(over[id] ?? {}) }));
function full(c, d, o = {}) { cam = { Z: c[0], cx: c[1], cy: c[2] }; composite(d.back, d.front, { backBlur: o.bb ?? 0, frontBlur: o.fb ?? 0, glow: o.glow ?? [], bloom: 0.32 }); }
function split(a, da, b, db, o = {}) {
  splitFrame({ cam: { Z: a[0], cx: a[1], cy: a[2] }, back: da.back, front: da.front, o: { backBlur: o.ab ?? 0, glow: o.ag ?? [], bloom: 0.32 } },
    { cam: { Z: b[0], cx: b[1], cy: b[2] }, back: db.back, front: db.front, o: { backBlur: o.bb ?? 8, glow: o.bg ?? [], bloom: 0.32 } });
}
function title(text, y, size = 96, t = 1) { revealWords(text, W / 2, y, `700 ${size}px "Inter Display"`, t, { dur: 0.01 }); }
function keycap(label, x, y, size = 110) {
  g.save(); g.shadowColor = 'rgba(80,90,255,.45)'; g.shadowBlur = 30; g.fillStyle = 'rgba(22,24,40,.92)'; rrect(x, y, size, size, 22); g.fill(); g.shadowColor = 'transparent';
  g.strokeStyle = 'rgba(170,180,255,.35)'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#eef0ff'; g.font = `600 ${size * 0.44}px Inter`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, x + size / 2, y + size / 2); g.restore();
}
const PIC = {};
async function loadPics() {
  await Promise.all(['img08', 'img11', 'img12', 'img13', 'img14', 'img16', 'img17', 'img18', 'img19', 'img20'].map((k) => new Promise((r) => { const im = new Image(); im.onload = () => { PIC[k] = im; r(); }; im.src = '../brief/' + k + '.jpg'; })));
}
// A brief picture as a floating glass panel at a whole-number scale (nearest neighbour).
function panel(im, src, scale, cx, cy, o = {}) {
  const [x0, y0, w0, h0] = src, w = w0 * scale, h = h0 * scale, x = Math.round(cx - w / 2), y = Math.round(cy - h / 2);
  g.save(); g.shadowColor = 'rgba(70,80,255,.35)'; g.shadowBlur = 80; g.fillStyle = '#000'; rrect(x, y, w, h, 34); g.fill(); g.restore();
  g.save(); rrect(x, y, w, h, 34); g.clip(); g.imageSmoothingEnabled = false; g.drawImage(im, x0, y0, w0, h0, x, y, w, h); o.over?.(x, y, w, h); g.restore();
  g.save(); rrect(x + 0.5, y + 0.5, w - 1, h - 1, 34); g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 1.5; g.stroke(); g.restore();
}
function plainBg() { cam = { Z: 2, cx: 900, cy: 480 }; composite(() => wallpaper({ x: 900, y: 480 }), () => {}, { backBlur: 6, bloom: 0.2 }); }

// ---------------------------------------------------------------- the shots (key moment of each)
const FOUR = ['api', 'mkt', 'web', 'search'], SIX = ['api', 'mkt', 'web', 'search', 'billing', 'infra'];
const SHOTS = [
  () => full([12, 1410, 214], desk({ birds: perched(FOUR) }), { bb: 10, glow: [{ x: W / 2, y: 900, r: 700, c: 'rgba(80,200,255,.3)' }] }),
  () => { full([6, 1219, 176], desk({ birds: perched(FOUR), hover: 2 }), { bb: 10 }); cursor(1223, 214); },
  () => full([8, 1494, 330], desk({ birds: perched(FOUR), nest: [3, 6] }), { bb: 10, glow: [{ x: W / 2, y: 1000, r: 600, c: 'rgba(255,214,110,.22)' }] }),
  () => full([6, 1275, 290], desk({ birds: perched(FOUR, { mkt: { hidden: true } }), needs: true, sign: { roll: 0.55, name: 'Marketing', c: '#3d5a80', text: ASK, who: 1 } }), { bb: 10 }),
  () => full([5.2, 1236, 432], desk({ wins: ['api'], birds: [], perchLen: 26, working: false, app: 'Terminal' }), { glow: [{ x: W / 2, y: 960, r: 640, c: 'rgba(120,110,255,.3)' }] }),
  () => full([7, 1412, 206], desk({ birds: perched(['api']).map((b) => ({ ...b, slot: 3 })), n: 4 }), { bb: 9 }),
  () => split([3.6, 1200, 598], desk({ wins: ORDER_ALL }), [3.2, 1230, 300], desk({ birds: perched(FOUR), chip: 6 })),
  () => { full([3.4, 1050, 290], desk({ birds: perched(SIX), perchLen: 450, chip: 4 }), { bb: 8 }); const G = homeGeo(HOME, 450); cursor(G.x0W + 2, PERCH_Y + 4, 0.3); },
  () => { full([0.68, 768, 520], desk({ birds: perched(SIX), perchLen: 450, chip: 4 }), { bb: 0 }); wordmark(1, 330, 150); },
  () => { full([4, 1262, 250], desk({ birds: perched(SIX), perchLen: 450, chip: 4, hover: 3 }), { bb: 8 }); const G = homeGeo(HOME, 450); cursor(G.slot(6, 3) + 4, PERCH_Y - 14); },
  () => full([6, 1330, 236], desk({ birds: perched(SIX, { web: { mood: 'thinking' }, billing: { helpers: 2 } }), perchLen: 450, chip: 4 }), { bb: 9 }),
  () => split([3.4, 1180, 452], desk({ wins: ORDER_ALL }), [3.4, 1420, 292], desk({ birds: perched(SIX, { api: { mood: 'done', label: { flag: 'done', text: 'Done ✓' } } }), perchLen: 450, chip: 4, nest: [5, 7], hover: 0 })),
  () => { plainBg(); panel(PIC.img19, [0, 0, 900, 680], 1, W / 2, 900); title('One plain line of what happened.', 380, 62); },
  () => split([3.1, 1180, 676], desk({ wins: ORDER_ALL }), [3, 1124, 332], desk({ birds: perched(FOUR, { mkt: { at: { x: 1066, y: 300 }, mood: 'needs', label: { flag: 'needs', text: 'Needs you' } } }), needs: true, chip: 6 }), { ag: [{ x: W / 2, y: H / 4, r: 600, c: 'rgba(255,180,84,.16)' }] }),
  () => full([3, 1275, 290], desk({ birds: perched(FOUR), hover: 1, battery: 85, chip: 6, sign: { roll: 1, name: 'Usage', c: '#6b4f35', text: "You've used 85% of your 5-hour limit. It resets at 5:00 PM." } }), { bb: 6 }),
  () => { full([4, 1300, 270], desk({ birds: perched(FOUR, { web: { out: true, label: { flag: 'out', text: 'Back at 5:00 PM' } } }), battery: 100, chip: 6, sign: { roll: 1, name: 'Usage', c: '#6b4f35', text: "You've hit your 5-hour limit. Your birds are out of juice until 5:00 PM." } }), { bb: 8 }); },
  () => { // Murmuration: the flock swirls after the pointer
    const T = 1.7, px = 1180, py = 330;
    full([3.4, 1200, 330], desk({ birds: [], perchLen: 450, working: true, chip: 0 }), { bb: 10 });
    const Zh = cam.Z * HS, U = 1.6 * Zh;
    CH.forEach((b, i) => { const a = T * 2.2 + i * 0.63, r = 40 + (i % 4) * 14; drawBird({ kind: b.kind, mood: 'onit', t: T + i * 0.2, cx: sx(px + Math.cos(a) * r * 1.3), feetY: sy(py + Math.sin(a) * r * 0.8) , U }); });
    cursor(px, py); keycap('⌥', W / 2 - 125, 250); keycap('X', W / 2 + 15, 250);
  },
  () => { const G = homeGeo(HOME, 450); full([6, G.slot(6, 2), 200], desk({ birds: perched(SIX, { search: { mood: 'done', dt: 0.1 } }), perchLen: 450, chip: 4 }), { bb: 9 }); cursor(G.slot(6, 2) + 6, PERCH_Y - 10, 0.25); },
  () => { // Bird Stack: two birds sit on a third; the higher ones sway more
    const G = homeGeo(HOME, 450);
    full([5, 1300, 210], desk({ birds: perched(SIX, { web: { hidden: true }, search: { hidden: true } }), perchLen: 450, chip: 4 }), { bb: 9 });
    const Zh = cam.Z * HS, U = 1.6 * Zh, x = G.slot(6, 4), f0 = PERCH_Y - 3 * HS;
    drawBird({ kind: 'owl', mood: 'still', cx: sx(x + 2), feetY: sy(f0 - 17 * 1.6 * HS), U }); drawBird({ kind: 'parrot', mood: 'still', cx: sx(x + 5), feetY: sy(f0 - 34 * 1.6 * HS), U });
  },
  () => { // Egg Toss: an egg pulled from the nest on a slingshot band, its dotted path shown
    full([5, 1478, 340], desk({ birds: perched(FOUR), chip: 6, nest: [4, 7] }), { bb: 9 });
    const G = homeGeo(HOME, 300), Zh = cam.Z * HS, nx = G.hxW + 24 * HS, ny = PERCH_Y + 48 * HS + 14, ex = nx - 40, ey = ny + 30;
    g.save(); g.strokeStyle = '#e8d6a8'; g.lineWidth = 1.2 * Zh; g.beginPath(); g.moveTo(sx(nx - 14), sy(ny + 2)); g.lineTo(sx(ex), sy(ey)); g.lineTo(sx(nx + 14), sy(ny + 2)); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.8)'; for (let k = 1; k < 12; k++) { const t = k / 12, x = ex + (nx - ex) * 2.2 * t, y = ey - 120 * t + 150 * t * t; g.beginPath(); g.arc(sx(x), sy(y), 0.8 * Zh, 0, 7); g.fill(); } g.restore();
    eggSprite(sx(ex), sy(ey), 1.6 * Zh); cursor(ex + 2, ey + 3, 0);
  },
  () => { plainBg(); panel(PIC.img14, [180, 120, 540, 414], 2, W / 2, 1000); title('Flock Party', 330, 110); },
  () => { full([20, 1270, 200], desk({ birds: [], working: false, perchLen: 26 }), { bb: 14, fb: 14 }); drawBird({ kind: 'phoenix', mood: 'stretch', t: 0.6, cx: W / 2, feetY: 1260, U: 24 }); title('The Phoenix', 420, 104); },
  () => { full([4, 1310, 250], desk({ home: 'lighthouse', birds: perched(FOUR), chip: 6 }), { bb: 9 }); title('Lighthouse', 420, 110); },
  () => { plainBg(); panel(PIC.img19, [0, 0, 900, 680], 1, W / 2, 940, { over: (x, y, w, h) => { g.save(); g.beginPath(); g.rect(x + w / 2, y, w / 2, h); g.clip(); g.drawImage(PIC.img16, x, y); g.restore(); g.fillStyle = '#fff'; g.fillRect(x + w / 2 - 1, y, 2, h); } }); title('Light and dark', 380, 92); },
  () => { plainBg(); const lines = ['Reads only what each app says', "it's doing.", 'Never sees your code,', 'files or messages.', 'Never approves anything for you.'];
    g.save(); g.fillStyle = 'rgba(16,18,34,.7)'; rrect(90, 640, 900, 640, 40); g.fill(); g.strokeStyle = 'rgba(255,255,255,.12)'; g.stroke(); g.restore();
    title('Private by design', 760, 72); lines.forEach((l, i) => revealWords(l, W / 2, 880 + i * 74, '500 46px Inter', 1, { dur: 0.01, color: '#c9d0ea' })); },
  () => { full([4, 1430, 300], desk({ birds: [], working: false, perchLen: 26, nest: [5, 24] }), { bb: 12 }); wordmark(1, 420, 150); g.save(); g.font = '600 46px Inter'; g.fillStyle = 'rgba(230,234,255,.9)'; g.textAlign = 'center'; g.fillText('Coming soon', W / 2, 510); g.restore(); },
];
makeFilm({ TOTAL: SHOTS.length / FPS, draw: (T) => SHOTS[Math.min(SHOTS.length - 1, Math.round(T * FPS))](), cues: () => {}, meta: { shots: SHOTS.length } });
const _ready = window.FILM.ready; window.FILM.ready = async function () { await loadPics(); return _ready.call(this); };
