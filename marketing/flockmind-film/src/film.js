// Flockmind showcase film (9:16, 1080x1920, 30 fps, 44.5 s, 120 BPM). 15 shots, opening on "Needs you".
// Every app behaviour has a source in TRUTH.md (brief, live preview pages, or the Flockmind chat: FC, FC2).
'use strict';
const HOME = 'ufo';
// ---------------------------------------------------------------- shot list (start, end) - cuts on beats
const S = {
  hook: [0, 3.0], start: [3.0, 4.0], fill: [4.0, 7.5], stretch: [7.5, 9.0], reveal: [9.0, 11.0], point: [11.0, 13.5],
  egg: [13.5, 17.0], needs: [17.0, 23.0], limit: [23.0, 26.0], games: [26.0, 30.0], party: [30.0, 33.5],
  homes: [33.5, 37.0], window: [37.0, 39.5], privacy: [39.5, 42.0], end: [42.0, 44.5],
};
const TOTAL = 44.5;
const shotAt = (T) => Object.entries(S).find(([, [a, b]]) => T >= a && T < b)?.[0] ?? 'end';

// ---------------------------------------------------------------- the day's chats (terminals, so no "You" bird; Cursor's own window is)
const C = {
  api: { kind: 'cardinal', name: 'API', short: 'Fixing sign-in', c: '#a3201f' },
  web: { kind: 'owl', name: 'Web', short: 'Writing tests', c: '#6b4f35' },
  docs: { kind: 'robin', name: 'Docs', short: 'Reading a web page', c: '#7d6247' },
  mkt: { kind: 'penguin', name: 'Marketing', short: 'Drafting posts', c: '#3d5a80' },
  billing: { kind: 'turkey', name: 'Billing', short: 'Writing the plan', c: '#a0602b' },
  infra: { kind: 'crow', name: 'Infra', short: 'Checking the build', c: '#3b4160' },
  mobile: { kind: 'bluejay', name: 'Mobile', short: 'Writing code', c: '#2f5fae' },
  data: { kind: 'kiwi', name: 'Data', short: 'Writing code', c: '#6e5238' },
  design: { kind: 'flamingo', name: 'Design', short: 'Writing code', c: '#c2557e' },
  search: { kind: 'parrot', name: 'Search', short: 'Writing code', c: '#2f7a3e' },
  notes: { kind: 'hen', name: 'Notes', short: '', c: '#a36d3c' },
  emails: { kind: 'duck', name: 'Emails', short: '', c: '#8a7a5a' },
};
const NAP = ['data', 'mobile', 'infra'];              // this week's chats, napping before the day starts
const ASK = 'Which launch date should the posts use: Friday or Monday?';
const LEN0 = 240, LEN1 = 340;                          // default perch, and dragged to the longest (FC2)
const spot = (len, n, k) => homeGeo(HOME, len).slot(n, n - 1 - k);  // spot 0 is next to the home
const nFor = (len) => (len >= 330 ? 6 : 4);

// ---------------------------------------------------------------- windows
const DOC = ['# Launch notes', '', '## Waitlist', '- Email goes out Thursday', '- Posts on TikTok, Instagram and X', '', '## Open questions', '- Price page copy', '- Which screenshots for the store'];
const doc = {
  id: 'doc', x: 990, y: 296, w: 530, h: 420, title: 'launch-notes.md', depth: 1, openAt: -1, draw(win, ox, oy) {
    const T = NOW / 1000, X = win.x + ox + 24, Y = win.y + oy + 60; g.textBaseline = 'middle';
    DOC.forEach((l, i) => { const h1 = l.startsWith('# '), h2 = l.startsWith('## '); g.font = h1 ? SANS(20, 700) : h2 ? SANS(15, 700) : SANS(14, 400); g.fillStyle = h1 || h2 ? '#eef0f8' : '#aeb5cc'; g.fillText(l.replace(/^#+ /, ''), sx(X), sy(Y + i * 26 + (h1 ? 0 : 6))); });
    const typed = '- Who records the voiceover?', n = Math.max(0, Math.min(typed.length, Math.floor((T + 0.6) * 16))); g.font = SANS(14, 400); g.fillStyle = '#e6e9f5';
    const s = typed.slice(0, n), yy = sy(Y + DOC.length * 26 + 6); g.fillText(s, sx(X), yy);
    if (Math.floor(T * 2.4) % 2 === 0 || n < typed.length) { g.fillStyle = '#9fb4ff'; g.fillRect(sx(X) + g.measureText(s).width + P(1), yy - P(9), P(1.6), P(18)); }
  },
};
const L = (s) => ({ at: -1, segs: s });
const ANSWER = { at: S.needs[0] + 3.95, typed: 'Friday', enter: S.needs[0] + 4.6 };
const WINS = {
  billing: termWin('billing', 40, 60, 450, 170, 'billing — claude', -1, 0.95, [L([p_('~/acme/billing '), pr_('❯ '), tx_('claude "plan the invoice export"')]), L([tl_('● '), tx_('Task: read the invoice tables')]), L([tl_('● '), tx_('Writing the plan')])]),
  infra: termWin('infra', 520, 60, 440, 170, 'infra — gemini', -1, 0.96, [L([p_('~/acme/infra '), pr_('❯ '), tx_('gemini -i "why is the build slow?"')]), L([['✦ ', '#8ab4ff'], tx_('Checking the build')])]),
  api: termWin('api', 40, 250, 450, 170, 'api — claude', -1, 0.96, [L([p_('~/acme/api '), pr_('❯ '), tx_('claude "fix the sign-in loop"')]), L([tl_('● '), tx_('Read src/auth/session.ts')]), L([tl_('● '), tx_('Update src/auth/session.ts '), ok_('+6 −2')])]),
  web: termWin('web', 520, 250, 440, 170, 'web — gemini', -1, 0.95, [L([p_('~/acme/web '), pr_('❯ '), tx_('gemini -i "test the cart"')]), L([['✦ ', '#8ab4ff'], tx_('Writing tests/cart.test.tsx')])]),
  mobile: termWin('mobile', 40, 440, 450, 160, 'mobile — codex', -1, 0.95, [L([p_('~/acme/mobile '), pr_('❯ '), tx_('codex "add offline mode"')]), L([dm_('• '), tx_('Edited src/sync/queue.ts')])]),
  docs: termWin('docs', 520, 440, 440, 160, 'docs — claude', -1, 0.96, [L([p_('~/acme/docs '), pr_('❯ '), tx_('claude "update the API guide"')]), L([tl_('● '), tx_('Fetch developer.example.com/api')])]),
  data: termWin('data', 40, 620, 450, 150, 'data — codex', -1, 0.95, [L([p_('~/acme/data '), pr_('❯ '), tx_('codex "dedupe the user import"')]), L([dm_('• '), tx_('Edited scripts/import.py')])]),
  design: termWin('design', 520, 620, 440, 150, 'app — claude', -1, 0.95, [L([p_('~/acme/app '), pr_('❯ '), tx_('claude "match the new icon set"')]), L([tl_('● '), tx_('Update src/ui/icons.tsx')])]),
  search: editorWin('search', 40, 790, 700, 150, 'search — Cursor', -1, 0.95, { askAt: -1, ask: 'Add fuzzy matching to search', typeRate: 99, steps: [[-1, 'Editing score.ts', true]] }),
  doc,
  mkt: termWin('mkt', 996, 560, 524, 250, 'site — codex', -1, 1, [
    L([p_('~/acme/site '), pr_('❯ '), tx_('codex "draft launch posts"')]), L([dm_('• '), tx_('Read docs/launch.md')]), L([dm_('• '), tx_('Drafted posts for TikTok, Instagram and X')]), L([]),
    { at: -1, segs: [['Which launch date should the posts use:', TC.ask, 700]], bar: TC.bar }, { at: -1, segs: [['Friday or Monday?', TC.ask, 700]], bar: TC.bar },
    { at: ANSWER.at, segs: [pr_('› '), tx_('Friday')], pre: 2, type: 14, typeAt: ANSWER.at, caret: TC.txt, caretUntil: ANSWER.enter },
    { at: ANSWER.enter + 0.15, segs: [dm_('• '), tx_('Using Friday in all three posts')] },
  ]),
};
const ORDER = ['billing', 'infra', 'api', 'web', 'mobile', 'docs', 'data', 'design', 'search', 'mkt', 'doc'];

// ---------------------------------------------------------------- the perch at time T
// Working birds sit first from the home outwards (FC2: out of juice, working, thinking, just finished); napping birds
// fill leftover room up to about three quarters; working chats that don't fit become one "+N" chip at the tip.
const START = { api: 3.62, web: 4.47, docs: 5.12, mkt: 5.77, billing: 6.2, infra: 6.5, mobile: 6.75, data: 6.95, design: 7.12, search: 7.27 };
function perchAt(T) {
  const id = shotAt(T);
  let len = LEN1;
  if (T < S.stretch[0] + 0.3 && T >= S.start[0]) len = LEN0;
  else if (id === 'stretch') len = lerp(LEN0, LEN1, ease(seg(T, S.stretch[0] + 0.3, S.stretch[0] + 1.1)));
  const n = nFor(len);
  let working, napping = [];
  if (id === 'start' || id === 'fill' || (id === 'stretch' && T < S.stretch[0] + 0.3)) {
    working = Object.keys(START).filter((k) => T >= START[k]);
    const room = Math.max(0, 3 - working.length); napping = NAP.slice(0, room);
  } else if (['hook', 'stretch', 'reveal'].includes(id)) working = ['api', 'web', 'docs', 'mkt', 'billing', 'infra', 'mobile', 'data', 'design', 'search'];
  else if (id === 'point') working = ['api', 'web', 'docs', 'mkt', 'billing', 'infra'];   // later in the day: six chats still running
  else if (id === 'egg') working = ['web', 'docs', 'mkt', 'billing', 'infra', 'api'];
  else working = ['web', 'docs', 'mkt', 'billing', 'infra', 'api'];
  // state overrides per shot
  const st = {};
  if (id === 'point') { st.docs = 'thinking'; st.billing = 'helpers'; }
  if (id === 'egg') st.api = 'done';
  if (id === 'limit' && T >= S.limit[0] + 1.6) st.docs = 'out';
  const needsOn = (id === 'hook' && T >= HOOK.fly) || (id === 'needs' && T < S.needs[0] + 2.75);
  if (needsOn) working = working.filter((k) => k !== 'mkt');
  const order = { out: 0, working: 1, helpers: 1, thinking: 2, done: 3 };
  working.sort((a, b) => (order[st[a] ?? 'working'] - order[st[b] ?? 'working']));
  const shown = working.slice(0, n), extra = working.length - shown.length;
  const room = Math.max(0, Math.round(n * 0.75) - shown.length);
  const birds = shown.map((k, j) => {
    const s = st[k] ?? 'working', b = { ...C[k], id: k, slot: n - 1 - j, dt: (START[k] ?? j) * 0.7 };
    b.mood = s === 'thinking' ? 'thinking' : s === 'done' ? 'done' : 'working';
    if (s === 'helpers') b.helpers = 1;
    if (s === 'out') b.out = true;
    if (START[k] != null && T - START[k] < 2.5 && T >= START[k]) b.mood = 'onit'; // a new bird hops with its wings for 2.5 s
    return b;
  });
  napping.slice(0, room).forEach((k, j) => birds.push({ ...C[k], id: k, slot: n - 1 - shown.length - j, mood: 'asleep', dt: j }));
  return { len, n, birds, extra, needs: needsOn };
}

// ---------------------------------------------------------------- the "+N" chip, the nest and its eggs (FC2 specs, in app points x 1.25)
function plusChip(len, n) {
  if (n <= 0) return;
  const Zh = cam.Z * HS, G = homeGeo(HOME, len), x = sx(G.x0W) - 16 * Zh, y = sy(PERCH_Y) - 22 * Zh, s = `+${n}`;
  g.save(); g.font = `700 ${10 * Zh}px Inter`; const w = g.measureText(s).width + 9 * Zh, h = 15 * Zh;
  g.fillStyle = '#2a2433'; rrect(x - w / 2, y - h / 2, w, h, 5 * Zh); g.fill();
  g.fillStyle = '#fff7e6'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y + 0.6 * Zh); g.restore();
}
function nestGeo(len) { const G = homeGeo(HOME, len); return { x: G.hxW + 24 * HS, top: PERCH_Y + (39 - 15) * 2 * HS }; } // hangs from the grass strip's bottom
function pxEgg(cx, cy, w, h, tint) { // a small pixel egg: cream with an outline (FC2)
  const rows = ['..kkk..', '.kwwwk.', 'kwhwwwk', 'kwwwwwk', 'kwwwwsk', '.kwwsk.', '..kkk..'], pal = { k: '#2a2433', w: tint ?? '#fbf1dc', h: '#ffffff', s: tint ? '#e0a820' : '#e2d3b1' };
  const cw = w / 7, ch = h / 7;
  rows.forEach((r, j) => [...r].forEach((c, i) => { if (c !== '.') { g.fillStyle = pal[c]; g.fillRect(Math.round(cx - w / 2 + i * cw), Math.round(cy - h / 2 + j * ch), Math.ceil(cw), Math.ceil(ch)); } }));
}
function nest(len, eggs, done) {
  const Zh = cam.Z * HS, N = nestGeo(len), x = sx(N.x), y0 = sy(N.top), cupTop = y0 + 12 * Zh;
  g.save(); g.fillStyle = '#2a2433'; g.fillRect(Math.round(x - 2.5 * Zh), y0, Math.round(5 * Zh), cupTop - y0 + Zh); g.fillStyle = '#c9b48a'; g.fillRect(Math.round(x - 1.5 * Zh), y0, Math.round(3 * Zh), cupTop - y0 + Zh);
  const w = 42 * Zh, h = 14 * Zh;
  for (let k = 0; k < Math.min(5, eggs); k++) pxEgg(x + (k - (Math.min(5, eggs) - 1) / 2) * 6.5 * Zh, cupTop + (k % 2 ? 1 : 0) * Zh - 1 * Zh, 5 * Zh, 6 * Zh);
  g.fillStyle = '#2a2433'; rrect(x - w / 2 - Zh, cupTop, w + 2 * Zh, h + Zh, 4 * Zh); g.fill();
  const tones = ['#8f6438', '#a8783f', '#6d4a2a'];
  for (let r = 0; r < 5; r++) for (let k = 0; k < 7; k++) { g.fillStyle = tones[(r + k) % 3]; g.fillRect(Math.round(x - w / 2 + k * 6 * Zh + (r % 2) * 3 * Zh), Math.round(cupTop + Zh + r * 2.6 * Zh), Math.round(5.4 * Zh), Math.round(2.2 * Zh)); }
  const s = `${done} done`; g.font = `700 ${10.5 * Zh}px Inter`; const bw = g.measureText(s).width + 10 * Zh, bh = 16 * Zh, by = cupTop + h + 3 * Zh;
  g.fillStyle = '#2a2433'; rrect(x - bw / 2, by, bw, bh, bh / 2); g.fill(); g.fillStyle = '#f4efe6'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, by + bh / 2 + 0.4 * Zh);
  g.restore(); return { x, cupTop };
}

// ---------------------------------------------------------------- the flying needs-you bird (FC2: a size bigger, flapping, "!", red placard)
const HOOK = { fly: 0.75, dur: 0.85 };
const MIDDLE = { x: 768, y: 433 };
function flyPos(T, t0) {
  const P0 = perchAt(t0 - 0.01), j = P0.birds.findIndex((b) => b.id === 'mkt'), home = { x: spot(P0.len, P0.n, j < 0 ? 3 : P0.n - 1 - P0.birds[j].slot), y: PERCH_Y - 3 * HS };
  const u = Math.max(0, T - t0), e = 1 - Math.exp(-u / 0.217); // FC: about 90% of the way in 0.5 s, settled by about 1 s
  const bob = Math.sin((T - t0) * 5.5) * 2.2 * seg(T, t0 + 0.9, t0 + 1.3);
  return { x: lerp(home.x, MIDDLE.x, e), y: lerp(home.y, MIDDLE.y, e) - Math.sin(clamp(e) * Math.PI) * 40 + bob };
}
function bigBird(kind, mood, T, p, U2) {
  const im = birdImage(kind, mood, 0, 0, T, U2, [-1, -1, 30, 31]); if (!im) return;
  g.save(); g.imageSmoothingEnabled = false; g.drawImage(im, Math.round(sx(p.x) - 14 * U2), Math.round(sy(p.y) - 29 * U2)); g.restore();
}
function flyingBird(T, t0) {
  const Zh = cam.Z * HS, U2 = 2.4 * Zh, p = flyPos(T, t0); bigBird('penguin', 'needs', T, p, U2);
  UI.set(g, Zh); UI.setBattery(null); const head = sy(p.y) - 20.5 * U2;
  UI.label(sx(p.x), head - 6.7 * Zh, head, 'Marketing', 'Needs you', UI.LOOK[HOME], 'placard', 'needs', C.mkt.c);
}

// ---------------------------------------------------------------- the menu bar's own bird (FC2: your open chat's bird, a chicken when none, then the number working)
function menuBird(text, alert) {
  const h = P(24), top = sy(0), my = top + h / 2 + P(0.5);
  g.save(); g.font = SANS(13, 600); g.textAlign = 'right'; g.textBaseline = 'middle'; const right = sx(SCR.w - 14) - g.measureText('Tue 10:14 AM').width - P(78);
  g.fillStyle = alert ? '#ff8a80' : '#f2f4fa'; g.fillText(text, right, my); const tw = g.measureText(text).width;
  const U = P(18) / 26; drawBird({ kind: 'chicken', mood: 'still', t: 0, cx: right - tw - P(12), feetY: top + P(21), U });
  g.restore();
}

// ---------------------------------------------------------------- the desktop for a frame
function desk(T, o = {}) {
  const par = { x: cam.cx, y: cam.cy }, P0 = o.perch ?? perchAt(T);
  return {
    back: () => {
      wallpaper(par);
      for (const id of ORDER) if (!(o.raise && id === 'mkt')) windowFrame({ ...WINS[id], alpha: 1, scale: 1, active: id === (o.active ?? 'doc') }, par);
      menuBar(par, o.app ?? 'Terminal'); if (o.menu) menuBird(o.menu, o.menuAlert);
    },
    front: () => {
      if (o.nest) nest(P0.len, o.nest[0], o.nest[1]);
      perchScene({ home: o.home ?? HOME, perchLen: P0.len, working: o.working ?? true, needs: o.needs ?? P0.needs, n: P0.n, birds: o.birds ?? P0.birds, hover: o.hover, battery: o.battery, sign: o.sign });
      if (P0.extra > 0 && !o.noChip) plusChip(P0.len, P0.extra);
      o.after?.();
    },
  };
}
const glow = (y, c = 'rgba(70,80,220,.25)', r = 620) => [{ x: W / 2, y, r, c }];
function frame(T, keysOrCam, d, o) { cam = typeof keysOrCam === 'function' ? keysOrCam(T) : keysOrCam; const s = d(); composite(s.back, s.front, o); }
let MOTION_CAMF = null;
function motionOf(f, T, cuts) { if (cuts.some((c) => Math.abs(c - T) <= 1.01 / FPS)) return null; const a = f(T - 0.5 / FPS), b = f(T + 0.5 / FPS); return { dx: (b.cx - a.cx) * b.Z, dy: (b.cy - a.cy) * b.Z, dz: b.Z / a.Z }; }
const CUTS = Object.values(S).map(([a]) => a);

// ---------------------------------------------------------------- pictures from the brief (shown at whole-number scales, nearest neighbour)
const PIC = {};
async function loadPics() { await Promise.all(['img12', 'img13', 'img14', 'img16', 'img17', 'img18', 'img19'].map((k) => new Promise((r) => { const im = new Image(); im.onload = () => { PIC[k] = im; r(); }; im.src = '../brief/' + k + '.jpg'; }))); }
function shotPic(im, src, scale, cx, cy, o = {}) { // a window or picture floating on the dark desktop
  const [x0, y0, w0, h0] = src, w = w0 * scale, h = h0 * scale, x = Math.round(cx - w / 2), y = Math.round(cy - h / 2), r = o.r ?? 30;
  g.save(); g.globalAlpha = o.a ?? 1; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 80; g.shadowOffsetY = 26; g.fillStyle = '#000'; rrect(x, y, w, h, r); g.fill(); g.restore();
  g.save(); g.globalAlpha = o.a ?? 1; rrect(x, y, w, h, r); g.clip(); g.imageSmoothingEnabled = false; g.drawImage(im, x0, y0, w0, h0, x, y, w, h); o.over?.(x, y, w, h); g.restore();
  g.save(); g.globalAlpha = o.a ?? 1; rrect(x + 0.5, y + 0.5, w - 1, h - 1, r); g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1.5; g.stroke(); g.restore();
  return { x, y, w, h };
}
function blank(T, c = 'rgba(70,80,220,.22)', y = 900) { cam = { Z: 2, cx: 1000, cy: 480 }; composite(() => wallpaper({ x: 1000, y: 480 }), () => {}, { glow: glow(y, c), bloom: 0.2, grain: 0.035 }); }

// ---------------------------------------------------------------- the shots
const SHOT = {};
// 1. HOOK: he's writing a doc; the Codex chat needs him; its bird flies to the middle of the screen; the camera follows.
const HEROZ = 22 / 3;
function hookCam(T, t0) {
  const look = { Z: 4 * (1 + 0.03 * seg(T, t0 - 0.75, t0)), cx: 1148, cy: 452 };
  if (T < t0) return look;
  const p = flyPos(T, t0), k = 1 - Math.pow(2, -8 * seg(T, t0, t0 + 0.9));
  const Z = Math.exp(lerp(Math.log(look.Z), Math.log(HEROZ), k)), want = { cx: p.x, cy: p.y - 30 + 160 / Z };
  return { Z: Z * (1 + 0.035 * seg(T, t0 + 0.9, t0 + 2.2)), cx: lerp(look.cx, want.cx, k), cy: lerp(look.cy, want.cy, k) };
}
SHOT.hook = (T) => {
  const t0 = HOOK.fly, f = (t) => hookCam(t, t0);
  const d = T < t0 ? 0 : 0.65 * seg(T, t0, t0 + 0.25);
  frame(T, f, () => desk(T, { menu: T < t0 ? '10' : '1 needs you', menuAlert: T >= t0 }), { backBlur: T < t0 ? 0 : 40 * d / 0.65, frontBlur: T < t0 ? 10 : 6 * d, backDim: T < t0 ? 0 : 0.72 * d / 0.65, frontDim: d, hero: T >= t0 ? () => flyingBird(T, t0) : null,
    glow: T < t0 ? glow(1000, 'rgba(70,80,220,.16)') : glow(780, `rgba(229,72,77,${0.24 * seg(T, t0, t0 + 0.5)})`, 600), motion: motionOf(f, T, CUTS), bloom: 0.3 });
  if (T >= 1.55) titleCard('It finds you.', T - 1.55, 1.45);
};
// 2. The day starts: napping birds on the default perch; claude; the API bird appears next to the home.
const CARDS = [
  ['api', 3.0, 'api — claude', 'claude "fix the sign-in loop"', 48], ['web', 3.85, 'web — gemini', 'gemini -i "test the cart"', 80],
  ['docs', 4.5, 'docs — claude', 'claude "update the API guide"', 90], ['mkt', 5.15, 'site — codex', 'codex "draft launch posts"', 80],
  ['billing', 5.72, 'billing — claude', 'claude "plan the invoice export"', 120], ['infra', 6.05, 'infra — gemini', 'gemini -i "why is the build slow?"', 140],
  ['mobile', 6.33, 'mobile — codex', 'codex "add offline mode"', 150], ['data', 6.55, 'data — codex', 'codex "dedupe the user import"', 170],
  ['design', 6.74, 'app — claude', 'claude "match the new icon set"', 190], ['search', 6.9, 'search — Cursor', 'Agent  Add fuzzy matching', 190],
];
function cards(T) {
  for (const [id, at, title, cmd, rate] of CARDS) {
    const t = T - at, life = Math.max(0.36, Math.min(0.75, (START[id] - at) + 0.3)), a = Math.min(seg(t, 0, 0.1), 1 - seg(t, life, life + 0.1)); if (a <= 0) continue;
    const segs = id === 'search' ? [[' Agent  ', '#c3a6ff', 700], ['Add fuzzy matching', TC.txt]] : [[' ❯ ', TC.prompt, 700], [cmd, TC.txt]];
    termCard(W / 2, 300, title, segs, Math.floor(Math.max(0, t - 0.05) * rate), a, { caret: true, w: 920, font: 40 });
  }
}
SHOT.start = (T) => {
  const t = T - S.start[0], k = ease(seg(t, 0.45, 1.0)), P0 = perchAt(T);
  const f = () => ({ Z: 8, cx: lerp(1462, spot(LEN0, 4, 0) + 8, k), cy: lerp(214, 206, k) });
  frame(T, f, () => desk(T, { perch: P0, working: T >= START.api }), { backBlur: 44, backDim: 0.55, glow: glow(900), motion: motionOf(f, T, CUTS), bloom: 0.3 });
  cards(T);
};
// 3. Every chat gets a bird: macro pan along the perch; it fills; working chats that don't fit become the "+N" chip.
SHOT.fill = (T) => {
  const t = T - S.fill[0], k = clamp(t / 2.1), P0 = perchAt(T);
  const f = (tt) => { const kk = clamp((tt - S.fill[0]) / 2.1), k2 = ease(seg(tt, S.fill[0] + 2.1, S.fill[0] + 2.6)); return { Z: 8 * (1 + 0.04 * kk) * (1 - 0.25 * k2), cx: lerp(lerp(spot(LEN0, 4, 0) + 10, spot(LEN0, 4, 3) - 4, kk), homeGeo(HOME, LEN0).x0W + 40, k2), cy: 206 }; };
  frame(T, f, () => desk(T, { perch: P0 }), { backBlur: 44, backDim: 0.55, glow: glow(900), motion: motionOf(f, T, CUTS), bloom: 0.3 });
  cards(T);
  if (t >= 0.2 && t < 3.45) titleCard('Every chat gets a bird.', t - 0.2, 3.25);
};
// 4. Stretch the perch: drag its tip; about 6 birds fit and the chip shrinks.
SHOT.stretch = (T) => {
  const t = T - S.stretch[0], P0 = perchAt(T), G = homeGeo(HOME, P0.len);
  const f = () => ({ Z: 4.6 * (1 + 0.03 * t / 1.5), cx: 1120, cy: 222 });
  frame(T, f, () => desk(T, { perch: P0, after: () => { const c0 = { x: G.x0W + 70, y: PERCH_Y + 60 }, tip = { x: homeGeo(HOME, P0.len).x0W + 2, y: PERCH_Y + 4 }; const c = t < 0.3 ? glide(T, S.stretch[0], S.stretch[0] + 0.3, c0, { x: homeGeo(HOME, LEN0).x0W + 2, y: PERCH_Y + 4 }) : tip; cursor(c.x, c.y, t > 0.28 && t < 0.6 ? 0.3 : 0); } }),
    { backBlur: 44, backDim: 0.55, glow: glow(900), motion: motionOf(f, T, CUTS), bloom: 0.3 });
};
// 5. Pull out to the whole desktop: ten sessions, the home on the edge, the menu bar's bird and "10". Flockmind.
SHOT.reveal = (T) => {
  const t = T - S.reveal[0], f = (tt) => { const k = expo(seg(tt, S.reveal[0], S.reveal[0] + 0.85)); return { Z: Math.exp(lerp(Math.log(7), Math.log(3.8), k)) * (1 + 0.025 * seg(tt, S.reveal[0] + 0.85, S.reveal[1])), cx: lerp(1478, 1318, k), cy: lerp(205, 236, k) }; };
  frame(T, f, () => desk(T, { menu: '10', app: 'Terminal' }), { backBlur: 0, backDim: 0.45, glow: glow(H * 0.42, 'rgba(80,190,255,.22)', 640), motion: motionOf(f, T, CUTS), bloom: 0.32 });
  if (t > 0.75) { const a = seg(t, 0.75, 1.0); g.save(); const tg = g.createLinearGradient(0, 1100, 0, H); tg.addColorStop(0, 'rgba(7,8,12,0)'); tg.addColorStop(0.4, `rgba(7,8,12,${0.85 * a})`); tg.addColorStop(1, `rgba(7,8,12,${0.9 * a})`); g.fillStyle = tg; g.fillRect(0, 1100, W, H - 1100); g.restore(); wordmark(t - 0.8, 1520, 150); }
};
// 6. Point at a bird: one label at a time. Thinking dots; a helper chick.
SHOT.point = (T) => {
  const t = T - S.point[0], P0 = perchAt(T), xs = [0, 1, 2].map((k) => spot(LEN1, 6, k));
  const hx = (id) => { const b = P0.birds.find((q) => q.id === id); return b ? spot(LEN1, 6, 5 - b.slot) : xs[0]; };
  const f = (tt) => { const u = tt - S.point[0], a = hx('api'), b = hx('web'), c = hx('mkt'); return { Z: 6.2 * (1 + 0.03 * u / 2.5), cx: u < 0.9 ? a : u < 1.7 ? lerp(a, b, ease(seg(u, 0.8, 1.05))) : lerp(b, c, ease(seg(u, 1.6, 1.85))), cy: 190 }; };
  const hoverId = t < 0.9 ? 'api' : t < 1.7 ? 'web' : 'mkt', hover = P0.birds.findIndex((b) => b.id === hoverId);
  frame(T, f, () => desk(T, { perch: P0, hover: t > 0.15 ? hover : undefined, after: () => { const b = P0.birds[hover]; if (b) { const x = spot(LEN1, 6, 5 - b.slot) + 4, y = PERCH_Y - 12; cursor(lerp(x - 30, x, seg(t % 0.8, 0, 0.25)), y); } } }),
    { backBlur: 44, backDim: 0.55, glow: glow(820), motion: motionOf(f, T, CUTS), bloom: 0.3 });
};
// 7. A task finishes: its bird hops with a note, flies to above the nest, hovers, the egg drops in, it flies back; the badge counts up.
const EGG = { start: S.egg[0] + 0.5, arc: 1.0, hover: 0.7, back: 1.0 };
function eggTrip(T, len) {
  const N = nestGeo(len), sp = { x: spot(len, 6, 5), y: PERCH_Y - 3 * HS }, above = { x: N.x, y: N.top + 4 };
  const t = T - EGG.start;
  if (t < 0) return null;
  if (t < EGG.arc) { const e = ease(t / EGG.arc); return { x: lerp(sp.x, above.x, e), y: lerp(sp.y, above.y, e) - Math.sin(e * Math.PI) * 30, drop: 0 }; }
  if (t < EGG.arc + EGG.hover) return { x: above.x, y: above.y + Math.sin(t * 8) * 1.5, drop: seg(t, EGG.arc + 0.3, EGG.arc + EGG.hover) };
  if (t < EGG.arc + EGG.hover + EGG.back) { const e = ease((t - EGG.arc - EGG.hover) / EGG.back); return { x: lerp(above.x, sp.x, e), y: lerp(above.y, sp.y, e) - Math.sin(e * Math.PI) * 30, drop: 1 }; }
  return null;
}
SHOT.egg = (T) => {
  const t = T - S.egg[0], P0 = perchAt(T), trip = eggTrip(T, P0.len), N = nestGeo(P0.len);
  const laid = T >= EGG.start + EGG.arc + EGG.hover, count = laid ? 7 : 6;
  const f = (tt) => { const k = ease(seg(tt, S.egg[0] + 0.45, S.egg[0] + 1.4)), kb = ease(seg(tt, S.egg[0] + 2.4, S.egg[0] + 3.3)); return { Z: 5.0, cx: lerp(spot(LEN1, 6, 5) + 40, N.x - 50, k * (1 - kb * 0.3)), cy: lerp(205, N.top - 6, k * (1 - kb)) }; };
  const birds = P0.birds.map((b) => (b.id === 'api' ? { ...b, hidden: !!trip, mood: 'done', label: t > 3.0 ? { flag: 'done', text: 'Done ✓' } : null } : b));
  frame(T, f, () => desk(T, { perch: P0, birds, nest: [laid ? 4 : 3, count],
    after: () => { if (trip) { const Zh = cam.Z * HS; drawBird({ kind: 'cardinal', mood: 'onit', t: T, cx: sx(trip.x), feetY: sy(trip.y), U: 1.6 * Zh }); if (trip.drop > 0 && trip.drop < 1) pxEgg(sx(N.x), sy(trip.y + 4 + 14 * trip.drop), 5 * Zh, 6 * Zh); }
      if (t > 2.85) { const x = spot(LEN1, 6, 5) + 6, y = PERCH_Y - 12; const c = glide(T, S.egg[0] + 2.85, S.egg[0] + 3.0, { x: x + 60, y: y + 60 }, { x, y }); cursor(c.x, c.y); }
      if (t < 0.5) termCard(W / 2, 300, 'api — claude', [[' ✓ ', TC.ok, 700], ['Tests pass. Sign-in fixed.', TC.txt]], 99, Math.min(1, t / 0.1) * (1 - seg(t, 0.4, 0.5)), { w: 920, font: 40 }); } }),
    { backBlur: 44, backDim: 0.55, glow: glow(900, 'rgba(255,214,110,.16)'), motion: motionOf(f, T, CUTS), bloom: 0.3 });
};
// 8. Needs you (the hook, continued): the sign drops; one click on it brings the Codex terminal to the front; the sign rolls up; he answers there.
SHOT.needs = (T) => {
  const t = T - S.needs[0], CLICK = S.needs[0] + 2.75, RAISE = CLICK + 0.07, G = homeGeo(HOME, LEN1);
  const SIGN = { Z: 2.6, cx: (G.x0W + G.x1W) / 2, cy: 318 };
  const TERMQ = { Z: 3.1, cx: 1176, cy: 700 };
  const f = (tt) => {
    const u = tt - S.needs[0];
    if (u < 2.8) { const from = { Z: HEROZ * 1.05, cx: MIDDLE.x, cy: MIDDLE.y - 30 + 160 / HEROZ }, k = ease(seg(u, 0, 0.26)); return { Z: Math.exp(lerp(Math.log(from.Z), Math.log(SIGN.Z), k)) * (1 + 0.03 * seg(u, 0.26, 2.8)), cx: lerp(from.cx, SIGN.cx, k), cy: lerp(from.cy, SIGN.cy, k) }; }
    const k = ease(seg(u, 3.35, 3.75)); return { Z: Math.exp(lerp(Math.log(SIGN.Z * 1.03), Math.log(TERMQ.Z), k)) * (1 + 0.02 * seg(u, 3.25, 6)), cx: lerp(SIGN.cx, TERMQ.cx, k), cy: lerp(SIGN.cy, TERMQ.cy, k) };
  };
  const raised = T >= RAISE, d = raised ? 0.7 * seg(T, RAISE, RAISE + 0.3) : 0;
  const BACK = [CLICK + 0.05, CLICK + 0.8], P0 = perchAt(T), back = T >= BACK[0] && T < BACK[1];
  const birds = P0.birds.map((b) => (b.id === 'mkt' && T < BACK[1] ? { ...b, hidden: true } : b));
  const homeSpot = () => { const PA = perchAt(BACK[1] + 0.01), b = PA.birds.find((q) => q.id === 'mkt'); return { x: b ? spot(PA.len, PA.n, PA.n - 1 - b.slot) : MIDDLE.x, y: PERCH_Y - 3 * HS }; };
  frame(T, f, () => desk(T, { raise: raised, perch: P0, birds, needs: T < CLICK, sign: { roll: rollAt(T, S.needs[0] + 0.1, CLICK + 0.04), name: 'Marketing', c: C.mkt.c, text: ASK }, after: () => {
      if (T < CLICK) flyingBird(T, S.needs[0] - 3);
      if (t > 2.35 && t < 3.2) { const c0 = { x: G.x1W - 40, y: 430 }, c1 = { x: (G.x0W + G.x1W) / 2 + 40, y: 322 }, c = glide(T, S.needs[0] + 2.35, CLICK - 0.02, c0, c1); cursor(c.x, c.y, T >= CLICK ? seg(T, CLICK, CLICK + 0.4) : 0); }
    } }),
    { backBlur: raised ? 6 * d : 40, backDim: raised ? d : 0.6, frontDim: d, whip: t < 0.3, spot: raised ? null : { x: W / 2, y: H / 2, r: 640, a: 0.6 }, glow: raised ? glow(960, 'rgba(255,180,84,.14)') : glow(H / 2),
      hero: raised ? () => { const k = easeOut(seg(T, RAISE, RAISE + 0.35)); g.save(); g.translate(0, (1 - k) * 40); windowFrame({ ...WINS.mkt, alpha: 1, scale: 0.96 + 0.04 * k, active: true, focus: 0.6 * k, depth: 1 }, { x: cam.cx, y: cam.cy }); g.restore();
        if (back) { const e = ease(seg(T, BACK[0], BACK[1])), h = homeSpot(), from = flyPos(BACK[0], S.needs[0] - 3), Zh = cam.Z * HS; // it stops asking and flies back to its spot
          drawBird({ kind: 'penguin', mood: 'onit', t: T, cx: sx(lerp(from.x, h.x, e)), feetY: sy(lerp(from.y, h.y, e) - Math.sin(e * Math.PI) * 40), U: 1.6 * Zh * lerp(1.5, 1, e) }); } } : null,
      motion: motionOf(f, T, CUTS), bloom: 0.3 });
  if (t >= 3.1 && t < 4.4) titleCard('One click.', t - 3.1, 1.3, 84);
};
// 9. The usage limit: Settings (Usage limit on), the 85% warning with batteries on labels, then the limit: a bird plays dead.
SHOT.limit = (T) => {
  const t = T - S.limit[0];
  if (t < 0.6) { blank(T); shotPic(PIC.img18, [20, 300, 420, 100], 2, W / 2, 900 + (1 - easeOut(seg(t, 0, 0.3))) * 30, { r: 26 }); return; }
  const P0 = perchAt(T), dead = t >= 1.6, G = homeGeo(HOME, LEN1);
  const fx = spot(LEN1, 6, 0);
  const f = (tt) => { const u = tt - S.limit[0], k = ease(seg(u, 2.35, 2.7)); return { Z: Math.exp(lerp(Math.log(2.45 * (1 + 0.03 * seg(u, 0.6, 2.35))), Math.log(5.2), k)), cx: lerp((G.x0W + G.x1W) / 2 + 22, fx - 20, k), cy: lerp(290, 196, k) }; };
  const sign = dead ? { roll: rollAt(T, S.limit[0] + 1.6), name: 'Usage', c: '#6b4f35', text: "You've hit your 5-hour limit. Your birds are out of juice until 5:00 PM." }
    : { roll: rollAt(T, S.limit[0] + 0.62, S.limit[0] + 1.45), name: 'Usage', c: '#6b4f35', text: "You've used 85% of your 5-hour limit. It resets at 5:00 PM." };
  const hov = P0.birds.findIndex((b) => b.id === (dead ? 'docs' : 'api'));
  frame(T, f, () => desk(T, { perch: P0, battery: dead ? 100 : 85, hover: hov, sign, birds: P0.birds.map((b) => (b.id === 'docs' && dead ? { ...b, label: { flag: 'out', text: 'Back at 5:00 PM' } } : b)) }),
    { backBlur: 40, backDim: 0.6, glow: glow(H / 2), spot: { x: W / 2, y: H / 2 + 120, r: 700, a: 0.5 }, motion: motionOf(f, T, CUTS), bloom: 0.3 });
};
// 10. Games: Option+X Murmuration (working birds first, up to 20), then Egg Toss with a golden fifth catch.
SHOT.games = (T) => {
  const t = T - S.games[0];
  if (t < 2.0) {
    const f = () => ({ Z: 3.0, cx: 1180, cy: 380 });
    const px = 1150 + Math.sin(t * 2.2) * 90, py = 400 + Math.cos(t * 1.7) * 70;
    frame(T, f, () => desk(T, { birds: [], noChip: true, after: () => {
      const ids = Object.keys(C), Zh = cam.Z * HS, U = 2 * Zh; // FC2: each about 40 x 55 pt, the "On it" pose
      ids.forEach((id, i) => { const out = easeOut(seg(t, 0.25 + i * 0.03, 0.75 + i * 0.03)), a = t * 2.4 + i * 0.52, r = 46 + (i % 4) * 16; const home = { x: spot(LEN1, 6, Math.min(5, i)), y: PERCH_Y };
        const x = lerp(home.x, px + Math.cos(a) * r * 1.4, out), y = lerp(home.y, py + Math.sin(a) * r * 0.8, out); drawBird({ kind: C[id].kind, mood: 'onit', t: T + i * 0.13, cx: sx(x), feetY: sy(y), U }); });
      cursor(px, py);
    } }), { backBlur: 40, backDim: 0.6, glow: glow(1000), motion: null, bloom: 0.3 });
    const k = easeOut(seg(t, 0, 0.25)); g.save(); g.globalAlpha = k; keycapF('⌥', W / 2 - 130, 300); keycapF('X', W / 2 + 20, 300); g.restore();
    titleCard('Option X', t - 0.1, 1.9, 72);
    return;
  }
  // Egg Toss: press on the nest and pull; the band; the dotted path; let go; caught; the fifth in a row is golden, with confetti.
  const u = t - 2.0, G = homeGeo(HOME, LEN1), N = nestGeo(LEN1);
  const f = () => ({ Z: 4.6, cx: N.x - 40, cy: N.top + 60 });
  frame(T, f, () => desk(T, { nest: [4, 23], after: () => {
    const Zh = cam.Z * HS, nx = N.x, ny = N.top + 12 * HS + 5;
    const pull = u < 0.9 ? easeOut(seg(u, 0.1, 0.8)) : 0, rel = seg(u, 0.9, 1.35);
    const ex = u < 0.9 ? nx - 52 * pull : lerp(nx - 52, nx, rel), ey = u < 0.9 ? ny + 46 * pull : lerp(ny + 46, ny, rel) - Math.sin(rel * Math.PI) * 70;
    if (u < 0.9) { g.save(); g.strokeStyle = '#8a5a2b'; g.lineWidth = 3 * Zh; g.beginPath(); g.moveTo(sx(nx - 20 * HS), sy(ny)); g.lineTo(sx(ex), sy(ey)); g.lineTo(sx(nx + 20 * HS), sy(ny)); g.stroke();
      for (let k = 1; k < 14; k++) { const q = k / 14, x = ex + (nx - ex) * q, y = ey + (ny - ey) * q - Math.sin(q * Math.PI) * 70; g.globalAlpha = 1 - q * 0.8; g.fillStyle = '#2a2433'; g.beginPath(); g.arc(sx(x), sy(y), 1.6 * Zh, 0, 7); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(sx(x), sy(y), 1.1 * Zh, 0, 7); g.fill(); } g.restore(); }
    if (u < 1.35) pxEgg(sx(ex), sy(ey), 16 * HS * cam.Z, 22 * HS * cam.Z, '#ffcf3f');
    if (u < 0.9) cursor(ex + 4, ey + 6, u > 0.1 ? 0.3 : 0);
    if (u >= 1.35) { const c = u - 1.35; g.save(); g.strokeStyle = `rgba(255,207,63,${1 - seg(c, 0, 0.6)})`; g.lineWidth = 3 * Zh; g.beginPath(); g.arc(sx(nx), sy(ny + 6), (10 + 40 * easeOut(seg(c, 0, 0.6))) * Zh, 0, 7); g.stroke();
      const cols = ['#ff7eb6', '#ffd23f', '#2ec4b6', '#ff9f1c', '#9b5de5'];
      for (let i = 0; i < 50; i++) { const a = i * 2.39, v = 40 + (i * 37) % 60, x = nx + Math.cos(a) * v * c * 1.2, y = ny - 20 + Math.sin(a) * v * c - 30 * c + 80 * c * c; g.fillStyle = cols[i % 5]; g.fillRect(sx(x), sy(y), 5 * Zh, 5 * Zh); }
      g.font = `800 ${14 * Zh}px Inter`; g.textAlign = 'center'; g.lineWidth = 3 * Zh; g.strokeStyle = '#2a2433'; g.strokeText('Streak 5', sx(nx), sy(ny - 26)); g.fillStyle = '#fff'; g.fillText('Streak 5', sx(nx), sy(ny - 26)); g.restore(); }
  } }), { backBlur: 40, backDim: 0.6, glow: glow(1000, 'rgba(255,207,63,.14)'), motion: null, bloom: 0.3 });
  titleCard('Egg Toss', u - 0.1, 1.9, 72);
};
function keycapF(label, x, y, size = 110) {
  g.save(); g.shadowColor = 'rgba(80,90,255,.45)'; g.shadowBlur = 30; g.fillStyle = 'rgba(22,24,40,.92)'; rrect(x, y, size, size, 22); g.fill(); g.shadowColor = 'transparent';
  g.strokeStyle = 'rgba(170,180,255,.35)'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#eef0ff'; g.font = `600 ${size * 0.44}px Inter`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, x + size / 2, y + size / 2); g.restore();
}
// 11. The Flock Party: Play's Dance card, "Dance now"; then the brief's party pictures, ending on the Phoenix DJ.
SHOT.party = (T) => {
  const t = T - S.party[0];
  if (t < 0.75) { blank(T); const r = shotPic(PIC.img17, [312, 142, 276, 228], 3, W / 2, 960, { r: 30 }); const a = toWorld(r.x + 3 * (448 - 312) + 120, r.y + 3 * (291 - 142) + 120), b = toWorld(r.x + 3 * (448 - 312), r.y + 3 * (291 - 142)); const c = glide(T, S.party[0], S.party[0] + 0.38, a, b); cursor(c.x, c.y, t > 0.4 ? seg(t, 0.4, 0.75) : 0); return; }
  if (t < 1.75) { blank(T, 'rgba(160,60,220,.25)'); shotPic(PIC.img13, [150, 0, 520, 534], 2, W / 2 + (t - 1.25) * -40, 960, { r: 0 }); return; }
  if (t < 2.5) { blank(T, 'rgba(160,60,220,.25)'); shotPic(PIC.img14, [190, 180, 510, 354], 2, W / 2, 980 + (t - 2.1) * -30, { r: 0 }); return; }
  blank(T, 'rgba(255,150,60,.22)'); shotPic(PIC.img12, [0, 0, 520, 320], 2, W / 2 + 80 - (t - 2.5) * 60, 960, { r: 0 });
  if (t > 2.6) titleCard('Your 100th task unlocks the Phoenix.', t - 2.6, 0.9, 58);
};
// 12. Seven homes, a cut on every half beat: the same perch line and birds.
const HOMES7 = ['honey', 'rocket', 'lighthouse', 'ufo', 'balloon', 'windmill', 'treehouse'];
SHOT.homes = (T) => {
  const t = T - S.homes[0], i = clamp(Math.floor(t / 0.5), 0, 6), home = HOMES7[i];
  const P0 = perchAt(T), Gh = homeGeo(home, LEN1);
  const f = () => ({ Z: 5.2 * (1 + 0.04 * ((t % 0.5) / 0.5)), cx: Gh.hxW - 10, cy: 250 });
  frame(T, f, () => desk(T, { home, perch: P0 }), { backBlur: 44, backDim: 0.6, glow: glow(900), motion: null, bloom: 0.3 });
  g.save(); g.font = '600 40px Inter'; g.fillStyle = 'rgba(230,234,255,.75)'; g.textAlign = 'center'; g.fillText(HOMES[home].name, W / 2, H - 260); g.restore();
};
// 13. The window: click the house; the Flockmind window in dark, a wipe to light; Settings with the four apps.
SHOT.window = (T) => {
  const t = T - S.window[0]; blank(T, 'rgba(70,80,220,.22)');
  if (t < 1.4) { const k = 0.85 + 0.15 * easeOut(seg(t, 0, 0.3)), wipe = ease(seg(t, 0.7, 1.15));
    shotPic(PIC.img19, [0, 0, 900, 680], 1, W / 2, 960 + (1 - k) * 300, { a: 1, over: (x, y, w, h) => { if (wipe > 0) { g.save(); g.beginPath(); g.rect(x, y, w * wipe, h); g.clip(); g.drawImage(PIC.img16, x, y); g.restore(); } } });
    titleCard('Light or dark.', t - 0.6, 0.8, 64); return; }
  const u = t - 1.4, k = easeOut(seg(u, 0, 0.3));
  shotPic(PIC.img18, [18, 140, 430, 500], 2, W / 2, 960 - u * 40, { a: k });
};
// 14. Privacy.
SHOT.privacy = (T) => {
  const t = T - S.privacy[0]; blank(T, 'rgba(70,80,220,.2)', 960);
  const lines = ['It only reads what', 'each app says it’s doing.', 'Never your code,', 'files or messages.'];
  g.save(); g.letterSpacing = '-1.5px'; lines.forEach((l, i) => revealWords(l, W / 2, 800 + i * 96, '600 72px "Inter Display"', t + 0.3 - i * 0.12, { dur: 0.4, rise: 20, color: i < 2 ? '#ffffff' : '#aab4ff' })); g.restore();
};
// 15. End: Flockmind, Coming soon, the perch line.
SHOT.end = (T) => {
  const t = T - S.end[0], c = OUT; g = OUT; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#07080c'; c.fillRect(0, 0, W, H);
  const rg = c.createRadialGradient(W / 2, 900, 0, W / 2, 900, 640); rg.addColorStop(0, `rgba(70,80,220,${0.26 * seg(t, 0, 0.6)})`); rg.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = rg; c.fillRect(0, 0, W, H);
  g.save(); g.letterSpacing = '-3px'; revealWords('Flockmind', W / 2, 930, '700 150px "Inter Display"', t + 0.25, { dur: 0.55, rise: 26, glow: 'rgba(120,130,255,.5)' }); g.restore();
  const k = easeOut(seg(t, 0.2, 0.8)), lw = 520 * k; c.save(); c.shadowColor = 'rgba(79,208,255,.9)'; c.shadowBlur = 18; c.fillStyle = 'rgba(160,236,255,.95)'; c.fillRect(W / 2 - lw / 2, 980, lw, 4); c.restore();
  revealWords('Coming soon', W / 2, 1080, '500 52px Inter', t - 0.7, { dur: 0.5, rise: 14, color: '#c6ccef' });
  grain(0.035);
};

// ---------------------------------------------------------------- VO (for Ali) and its few on-screen title cards live in the shots
const VO = [
  [0.8, 2.9, 'When an agent needs you, it finds you.'],
  [4.1, 6.0, 'Every agent chat gets its own bird.'], [6.0, 7.4, 'Claude Code, Codex, Cursor, Gemini CLI.'],
  [7.6, 8.9, 'Ten at once? Stretch the perch.'], [9.6, 10.8, 'This is Flockmind.'],
  [11.1, 13.3, 'Point at one to see what it’s doing.'],
  [17.1, 20.0, 'Its question drops on the sign.'], [20.0, 22.6, 'One click brings its app to the front.'],
  [23.1, 24.5, 'Near your limit, it warns you.'], [24.6, 25.9, 'Hit it, and a bird plays dead.'],
  [26.1, 29.8, 'Waiting? Play with your flock.'],
  [30.1, 31.9, 'After a long run, a party.'], [32.0, 33.4, 'Your hundredth task unlocks the Phoenix.'],
  [37.1, 39.4, 'Your flock, games and settings. Light or dark.'],
  [39.6, 41.9, 'It only reads what each app says it’s doing. Never your code, files or messages.'],
  [42.3, 44.2, 'Flockmind. Coming soon.'],
];
function draw(T) { NOW = T * 1000; g = OUT; SHOT[shotAt(T)](T); }
function cues() {
  const typed = (t0, n, rate) => { for (let k = 0; k < Math.min(n, 30); k++) cue(t0 + 0.05 + k / rate, 'key'); };
  // hook
  for (let k = 0; k < 9; k++) cue(0.05 + k / 14, 'key'); cue(0.55, 'dip'); cue(HOOK.fly, 'hit'); cue(HOOK.fly + 0.03, 'flap', 'penguin'); cue(HOOK.fly + 0.2, 'signature');
  // start + fill: a key run per card, Enter, a quiet chirp as each bird appears
  for (const [id, at, , cmd, rate] of CARDS) { typed(at, cmd.length, rate); cue(START[id] - 0.02, 'enter'); if (START[id] < 6.2) cue(START[id] + 0.02, 'chirp', C[id].kind); }
  cue(S.start[0], 'cutin'); cue(S.fill[0], 'drop');
  cue(S.stretch[0] + 0.28, 'click'); cue(S.stretch[0] + 0.3, 'slide');
  cue(S.reveal[0], 'whoosh'); cue(S.reveal[0] + 0.75, 'sparkle');
  cue(S.point[0] + 0.15, 'tick'); cue(S.point[0] + 0.9, 'tick'); cue(S.point[0] + 1.7, 'tick');
  cue(S.egg[0], 'cutin'); cue(EGG.start - 0.45, 'chirp', 'cardinal'); cue(EGG.start, 'flap', 'cardinal'); cue(EGG.start + EGG.arc + EGG.hover, 'egg'); cue(EGG.start + EGG.arc + EGG.hover + 0.05, 'tick');
  cue(S.needs[0], 'whip'); cue(S.needs[0] + 0.1, 'roll'); cue(S.needs[0] + 0.45, 'thud'); cue(S.needs[0] + 2.75, 'tightclick'); cue(S.needs[0] + 2.79, 'rollup'); cue(S.needs[0] + 2.82, 'rise');
  typed(ANSWER.at, 6, 14); cue(ANSWER.enter, 'enter');
  cue(S.limit[0], 'cutin'); cue(S.limit[0] + 0.62, 'roll'); cue(S.limit[0] + 1.45, 'rollup'); cue(S.limit[0] + 1.6, 'roll'); cue(S.limit[0] + 1.65, 'boing');
  cue(S.games[0], 'key'); cue(S.games[0] + 0.08, 'key'); cue(S.games[0] + 0.25, 'swirl'); cue(S.games[0] + 2.0, 'cutin'); cue(S.games[0] + 2.1, 'click'); cue(S.games[0] + 3.35, 'egg'); cue(S.games[0] + 3.37, 'sparkle');
  cue(S.party[0] + 0.4, 'click'); cue(S.party[0] + 0.75, 'cutin');
  for (let i = 0; i < 7; i++) cue(S.homes[0] + i * 0.5, 'swish');
  cue(S.window[0], 'whoosh'); cue(S.window[0] + 0.7, 'swish'); cue(S.window[0] + 1.4, 'swish');
  cue(S.privacy[0], 'whoosh'); cue(S.end[0], 'end');
}
const MUSIC = [[0, 'tension'], [3.0, 'calm'], [4.0, 'groove'], [11.0, 'groove'], [13.5, 'calm'], [17.0, 'hold'], [20.0, 'groove'], [23.0, 'hold'], [26.0, 'build'], [30.0, 'party'], [33.5, 'groove'], [37.0, 'calm'], [42.0, 'resolve']];
makeFilm({ TOTAL, draw, cues, meta: { TOTAL, music: MUSIC, shots: S, vo: VO } });
const _ready = window.FILM.ready; window.FILM.ready = async function () { await loadPics(); return _ready.call(this); };
