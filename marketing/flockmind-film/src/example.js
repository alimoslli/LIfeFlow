// The 10-second style example. A dark desktop; four agent chats start (Claude Code, Codex, Gemini CLI, Cursor) and each
// gets a bird on the default perch (about four birds). The Codex chat asks a question: its bird leaves the perch and flies
// toward the middle of the screen, the sign drops with the question, and one click on the sign brings that chat's app
// (its terminal) to the front. Cuts land on the 120 BPM grid (beats every 0.5 s, launches on dotted beats).
'use strict';
const TOTAL = 10;
const HOME = 'ufo', LEN = 300;
const GEO = homeGeo(HOME, LEN);

const CHATS = {
  api: { kind: 'cardinal', name: 'API', short: 'Fixing sign-in', c: '#a3201f', slot: 3, start: 1.85 },
  mkt: { kind: 'penguin', name: 'Marketing', short: 'Drafting posts', c: '#3d5a80', slot: 2, start: 3.05 },
  web: { kind: 'owl', name: 'Web', short: 'Writing tests', c: '#6b4f35', slot: 1, start: 3.78 },
  search: { kind: 'parrot', name: 'Search', short: 'Writing code', c: '#2f7a3e', slot: 0, start: 4.5 },
};
const ASK = 'Which launch date should the posts use: Friday or Monday?';
const FLY = { from: 5.6, to: 6.45, target: { x: 1066, y: 300 } };
const CLICK = 9.3, RAISE = 9.38, END = 9.6;

// ---------------------------------------------------------------- windows
const WINS = {
  api: termWin('api', 998, 372, 520, 182, 'api — claude', -1, 0.97, [
    { at: 0, segs: [p_('~/acme/api '), pr_('❯ '), tx_('claude "fix the sign-in redirect loop"')], pre: 13, type: 30, typeAt: 0.12, caret: TC.txt, caretUntil: 1.15 },
    { at: 1.25, segs: [tl_('● '), tx_('Read src/auth/session.ts')] },
    { at: 2.3, segs: [tl_('● '), tx_('Found it: /login sent people back to /login')] },
    { at: 3.4, segs: [tl_('● '), tx_('Update src/auth/session.ts '), ok_('+6 −2')] },
    { at: 4.6, segs: [tl_('● '), tx_('Write tests/session.test.ts')] },
    { at: 5.8, spin: 'Running tests', segs: [] },
  ]),
  mkt: termWin('mkt', 1008, 540, 512, 200, 'site — codex', 2.4, 0.985, [
    { at: 2.4, segs: [p_('~/acme/site '), pr_('❯ '), tx_('codex "draft three launch posts"')], pre: 14, type: 45, typeAt: 2.55, caret: TC.txt, caretUntil: 3.0 },
    { at: 3.05, segs: [dm_('• '), tx_('Read docs/launch.md')] },
    { at: 4.3, segs: [dm_('• '), tx_('Drafted posts for TikTok, Instagram and X')] },
    { at: 5.25, segs: [] },
    { at: 5.3, segs: [['Which launch date should the posts use:', TC.ask, 700]], bar: TC.bar },
    { at: 5.3, segs: [['Friday or Monday?', TC.ask, 700]], bar: TC.bar },
    { at: 5.45, segs: [pr_('› ')], caret: TC.txt },
  ]),
  web: termWin('web', 1000, 720, 518, 190, 'web — gemini', 3.15, 0.955, [
    { at: 3.15, segs: [p_('~/acme/web '), pr_('❯ '), tx_('gemini -i "write tests for the cart"')], pre: 13, type: 62, typeAt: 3.3, caret: TC.txt, caretUntil: 3.72 },
    { at: 3.78, segs: [['✦ ', '#8ab4ff'], tx_('Reading src/cart/Cart.tsx')] },
    { at: 5.0, segs: [['✦ ', '#8ab4ff'], tx_('Writing tests/cart.test.tsx')] },
    { at: 6.2, spin: 'Running 12 tests', segs: [] },
  ]),
  search: editorWin('search', 430, 60, 680, 290, 'search — Cursor', 3.9, 0.94, { askAt: 4.05, ask: 'Add fuzzy matching to search', typeRate: 75, steps: [[4.5, 'Reading src/search/index.ts'], [5.6, 'Editing score.ts'], [6.6, 'Writing code', true]] }),
};
const ORDER = ['api', 'mkt', 'web', 'search'];

// ---------------------------------------------------------------- shots and cameras
// Full-frame shots use CAM; split shots use TOP and BOT (cause above, effect below).
const CAM = [
  [0, 4.6, 1112, 430], [1.5, 5.2, 1236, 432, 'sine'],
  [1.5, 6.2, 1478, 212, 'cut'], [2.15, 7, 1412, 206, 'easeOut'], [2.5, 7.15, 1410, 207, 'linear'],
  [4.75, 3.0, 1300, 232, 'cut'], [5.5, 2.4, 1305, 330, 'ease'],
  [7.0, 2.4, 1236, 330, 'cut'], [7.6, 2.42, 1236, 328, 'linear'], [8.1, 3, 1275, 302, 'ease'], [9.0, 3.04, 1275, 302, 'linear'],
  [9.35, 2.6, 1262, 520, 'ease'], [10, 2.55, 1262, 524, 'linear'],
];
const TOP = [
  [2.5, 3.6, 1160, 596], [3.25, 3.75, 1200, 598, 'linear'],
  [3.25, 3.6, 1150, 776, 'cut'], [4.0, 3.75, 1200, 778, 'linear'],
  [4.0, 3.9, 1010, 138, 'cut'], [4.75, 4.0, 1020, 140, 'linear'],
  [5.5, 3.1, 1180, 676, 'cut'], [7.0, 3.3, 1180, 680, 'linear'],
];
const BOT = [
  [2.5, 4, 1340, 268], [3.25, 4, 1338, 268, 'linear'], [3.45, 4, 1262, 268, 'ease'], [4.0, 4, 1260, 268, 'linear'], [4.2, 4, 1170, 268, 'ease'], [4.75, 4, 1166, 268, 'linear'],
  [5.5, 3, 1290, 300, 'cut'], [6.5, 3, 1132, 330, 'ease'], [7.0, 3, 1124, 332, 'linear'],
];
const SPLITS = [[2.5, 4.75], [5.5, 7.0]];
const isSplit = (T) => SPLITS.some(([a, b]) => T >= a && T < b);

// ---------------------------------------------------------------- the flock at time T
function flockAt(T) {
  const out = [];
  for (const [id, c] of Object.entries(CHATS)) {
    if (T < c.start) continue;
    const b = { ...c, id, mood: 'working', dt: id.length * 0.31 };
    if (id === 'mkt' && T >= FLY.from) {
      const home = { x: GEO.slot(4, c.slot), y: PERCH_Y - 3 * HS }, k = ease(seg(T, FLY.from, FLY.to)), bob = Math.sin((T - FLY.from) * 6.5) * 3;
      b.at = { x: lerp(home.x, FLY.target.x, k), y: lerp(home.y, FLY.target.y, k) - Math.sin(k * Math.PI) * 34 + bob * k };
      b.mood = 'needs'; b.label = { flag: 'needs', text: 'Needs you' }; b.pop = seg(T, FLY.to - 0.2, FLY.to + 0.05);
    }
    out.push(b);
  }
  return out;
}

// ---------------------------------------------------------------- draw
function scene(T, o) {
  const par = o.par ?? { x: cam.cx, y: cam.cy };
  const app = T < 3.9 ? 'Terminal' : T < RAISE ? 'Cursor' : 'Terminal';
  const birds = flockAt(T), needs = T >= FLY.from;
  const perchLen = T < 1.55 ? 26 : lerp(26, LEN, easeOut(seg(T, 1.55, 1.9)));
  return {
    back: () => { wallpaper(par); for (const w of stackWins(WINS, ORDER, T, { id: 'mkt', at: RAISE })) windowFrame(w, par); menuBar(par, app); },
    front: () => {
      perchScene({ home: HOME, perchLen, working: T >= 1.55, needs, n: 4, birds, sign: { roll: rollAt(T, 7.0), name: 'Marketing', c: CHATS.mkt.c, text: ASK, who: 1 } });
      if (T > 8.95 && T < 10) { const a = { x: 1420, y: 430 }, b = { x: 1318, y: 314 }, c = glide(T, 9.0, CLICK - 0.02, a, b); cursor(c.x, c.y, T >= CLICK ? seg(T, CLICK, CLICK + 0.45) : 0); }
    },
  };
}
const glowAt = (x, y, r, c) => ({ x: sx(x), y: sy(y), r, c });
function draw(T) {
  if (isSplit(T)) {
    const top = camAt(TOP, T), bot = camAt(BOT, T);
    const mk = (c, keys, blur, glows) => { cam = { ...c }; const s = scene(T, { par: { x: c.cx, y: c.cy } }); return { cam: c, back: s.back, front: s.front, o: { backBlur: blur, frontBlur: 0, glow: glows, motion: camMotion(keys, T), bloom: 0.32 } }; };
    const g1 = T < 5.5 ? [{ x: W / 2, y: H / 4, r: 560, c: 'rgba(120,110,255,.22)' }] : [{ x: W / 2, y: H / 4, r: 600, c: 'rgba(255,180,84,.16)' }];
    const g2 = T < 5.5 ? [{ x: W / 2, y: H * 0.64, r: 520, c: 'rgba(80,200,255,.22)' }] : [{ x: W / 2, y: H * 0.64, r: 560, c: `rgba(255,90,80,${0.2 * seg(T, 6.2, 6.6)})` }];
    splitFrame(mk(top, TOP, 0, g1), mk(bot, BOT, 8, g2));
  } else {
    cam = camAt(CAM, T);
    const par = T < 1.5 ? { x: 1112, y: 430 } : T < 2.5 ? { x: 1412, y: 206 } : { x: 1262, y: 400 };
    const s = scene(T, { par });
    const bb = T < 1.5 ? 0 : T < 2.5 ? 9 : T < 5.5 ? 3 : T < 9.0 ? 6 : T < END ? 6 * (1 - seg(T, 9.0, 9.3)) : 14 * easeOut(seg(T, END, END + 0.35));
    const fb = T < END ? 0 : 10 * easeOut(seg(T, END, END + 0.35));
    const glow = T < 1.5 ? [glowAt(1170, 432, 640, 'rgba(120,110,255,.30)')] : T < 2.5 ? [glowAt(1410, 205, 760, 'rgba(80,200,255,.28)')]
      : T >= 7.0 && T < 9.3 ? [glowAt(1275, 300, 700, `rgba(90,190,255,${0.26 * seg(T, 7.0, 7.4)})`)] : [];
    composite(s.back, s.front, { backBlur: bb, frontBlur: fb, glow, motion: camMotion(CAM, T), bloom: 0.34 });
  }
  const caps = [[2.6, 4.72, 'Every agent chat gets its own bird.'], [5.55, 6.97, 'When one needs you, it flies over,'], [7.05, 8.97, 'and the sign drops with its question.'], [9.02, 10.3, 'One click brings its app to the front.']];
  for (const [a, b, s] of caps) if (T >= a && T < b) caption(s, T - a, b - a);
  if (T >= END) {
    const a = seg(T, END, END + 0.3), tg = g.createLinearGradient(0, 0, 0, H); tg.addColorStop(0, `rgba(5,6,16,${0.55 * a})`); tg.addColorStop(0.6, `rgba(5,6,16,${0.25 * a})`); tg.addColorStop(1, 'rgba(5,6,16,0)');
    g.fillStyle = tg; g.fillRect(0, 0, W, H); wordmark(T - END, 900, 150);
  }
}

function cues() {
  const typed = (t0, n, rate) => { for (let k = 0; k < n; k++) cue(t0 + k / rate, 'key'); };
  typed(0.12, 26, 30); cue(1.15, 'enter'); cue(1.5, 'cutin'); cue(1.55, 'slide'); cue(1.86, 'chirp', 'cardinal');
  cue(2.5, 'whoosh'); typed(2.55, 17, 45); cue(3.0, 'enter'); cue(3.06, 'chirp', 'penguin');
  cue(3.25, 'swish'); typed(3.3, 23, 62); cue(3.72, 'enter'); cue(3.79, 'chirp', 'owl');
  cue(4.0, 'swish'); typed(4.05, 28, 75); cue(4.45, 'enter'); cue(4.51, 'chirp', 'parrot');
  cue(4.75, 'whoosh'); cue(5.5, 'swish'); cue(5.6, 'flap', 'penguin'); cue(6.45, 'chime'); cue(7.0, 'roll'); cue(8.1, 'swish');
  cue(CLICK, 'click'); cue(END, 'swish');
}
makeFilm({ TOTAL, draw, cues, meta: { TOTAL, music: [[0, 'intro'], [2.5, 'groove'], [5.5, 'tension'], [7.0, 'hold'], [END, 'resolve']] } });
