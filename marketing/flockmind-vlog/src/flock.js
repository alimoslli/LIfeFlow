// Flockmind on the screen, to the build-86 specs (points; the screen is 1470 x 956 pt at 2 px/pt). The home, perch, birds
// and the sign are the app's own drawing code (app-core.js / app-ui.js via engine.js); placard, card, nest, egg trip and
// the menu-bar item follow the specs the Flockmind chat read from the app's code.
'use strict';
const HOME = 'treehouse';
cam = { Z: 2, cx: 735, cy: 478 };
const PT = 2; // px per pt
const X = (pt) => pt * PT;
const DOOR = () => ({ x: HOME_RIGHT - 48 + 30.5, y: PERCH_Y - 50 + 36 });
const LOOKT = { bg: '#f3e6c8', fg: '#2a1a10', edge: '#2a2433', stick: '#6d4a2a', trim: '#5e9e52', name: '#3f6b34' };

// ---- the perch: spots from the house edge, (len - 14) / 50 of them, at most 6
const nFit = (len) => Math.max(1, Math.min(6, Math.floor((len - 14) / 50)));
function spotX(len, k) { const G = homeGeo(HOME, len), n = nFit(len), sp = (len - 14) / n; return G.x1W - (sp / 2 + 3.75 + k * sp); }
function spotXs(len, k, nShown) { // while dragging, birds spread smoothly: even spacing over the current length
  const G = homeGeo(HOME, len), sp = (len - 14) / Math.max(nShown, 1); return G.x1W - (sp / 2 + 3.75 + k * sp);
}

// ---- placards (26 pt tall on a stick, 6 above the head): NAME in caps 7.5 pt heavy (0.4 spacing), words 10.5 pt bold
function placard(cxPt, headTopPt, name, words, flag = '', row = 0) {
  const look = LOOKT, bg = flag === 'needs' ? '#e5483d' : flag === 'done' ? '#23955a' : look.bg;
  const nameC = flag ? 'rgba(255,255,255,.85)' : look.name, fg = flag ? '#ffffff' : look.fg;
  g.save(); g.textBaseline = 'alphabetic';
  g.font = `800 ${X(7.5)}px Inter`; g.letterSpacing = `${X(0.4)}px`; const nw = g.measureText(name.toUpperCase()).width;
  g.letterSpacing = '0px'; g.font = `700 ${X(10.5)}px Inter`; const tw = g.measureText(words).width;
  const w = Math.max(nw, tw) + X(18), h = X(26), cx = X(cxPt), bottom = X(headTopPt - 6 - row * 31), x0 = Math.round(cx - w / 2), y0 = Math.round(bottom - h);
  g.fillStyle = '#2a2433'; g.fillRect(cx - X(2), y0 + h, X(4), X(headTopPt) - (y0 + h) + X(2));
  g.fillStyle = look.stick; g.fillRect(cx - X(1), y0 + h, X(2), X(headTopPt) - (y0 + h) + X(1.5));
  g.fillStyle = '#2a2433'; g.fillRect(x0 - X(1), y0 - X(1), w + X(2), h + X(2));
  g.fillStyle = bg; g.fillRect(x0, y0, w, h);
  const sh = g.createLinearGradient(x0, y0, x0 + w, y0 + h); sh.addColorStop(0, 'rgba(255,255,255,.10)'); sh.addColorStop(1, 'rgba(0,0,0,.05)'); g.fillStyle = sh; g.fillRect(x0, y0, w, h);
  g.fillStyle = flag ? 'rgba(255,255,255,.25)' : look.trim; g.fillRect(x0, y0, w, X(1.5));
  g.font = `800 ${X(7.5)}px Inter`; g.letterSpacing = `${X(0.4)}px`; g.fillStyle = nameC; g.fillText(name.toUpperCase(), x0 + X(9), y0 + X(10.5));
  g.letterSpacing = '0px'; g.font = `700 ${X(10.5)}px Inter`; g.fillStyle = fg; g.fillText(words, x0 + X(9), y0 + X(22));
  g.restore();
}

// ---- birds drawn by birdSvg at a point (feet), any size; flip to face the way they fly
function birdAt(kind, mood, t, xPt, feetPt, ptW = 32, flip = false, egg = false) {
  const U = X(ptW) / 16; // a perched bird (32 pt) is 16 sprite units wide
  const im = birdImage(kind, mood, 0, 0, t, U, [-1, -1, 30, 31]); if (!im) return;
  g.save(); g.imageSmoothingEnabled = false;
  const cx = Math.round(X(xPt)), fy = Math.round(X(feetPt));
  if (flip) { g.translate(cx, 0); g.scale(-1, 1); g.translate(-cx, 0); }
  g.drawImage(im, Math.round(cx - 14 * U), Math.round(fy - 29 * U));
  g.restore();
  if (egg) pxEgg(X(xPt), X(feetPt) + X(4), X(7), X(9));
}
function pxEgg(cx, cy, w, h, tint) {
  const rows = ['..kkk..', '.kwwwk.', 'kwhwwwk', 'kwwwwwk', 'kwwwwsk', '.kwwsk.', '..kkk..'], pal = { k: '#2a2433', w: tint ?? '#fbf1dc', h: '#ffffff', s: '#e2d3b1' };
  const cw = w / 7, ch = h / 7;
  rows.forEach((r, j) => [...r].forEach((c, i) => { if (c !== '.') { g.fillStyle = pal[c]; g.fillRect(Math.round(cx - w / 2 + i * cw), Math.round(cy - h / 2 + j * ch), Math.ceil(cw), Math.ceil(ch)); } }));
}

// ---- the nest (Stage drawNest, as in the film kit): 42 x 14 woven rows on a rope 12 under the house; up to 5 eggs 7 apart;
// the "N done" badge 3 under it (#2a2433, r8, 16 tall, #fff7e6 10.5 pt bold)
const NEST = () => ({ x: HOME_RIGHT - 24, top: PERCH_Y + 26 + 12 });
function bx(c, x, y, w, h) { g.fillStyle = c; g.fillRect(Math.round(X(x)), Math.round(X(y)), Math.round(X(x + w)) - Math.round(X(x)), Math.round(X(y + h)) - Math.round(X(y))); }
// a small egg, its top-left at (x, y) in points (6 x 7): the kit's drawNestEgg
function nestEgg(x, y, tint) {
  const ink = '#2a2433', shell = tint || '#fbf1dc';
  [[2, 0, 2, 1], [1, 1, 1, 1], [4, 1, 1, 1], [0, 2, 1, 4], [5, 2, 1, 4]].forEach(([a, b, w, h]) => bx(ink, x + a, y + b, w, h));
  bx(shell, x + 2, y + 1, 2, 1); bx(shell, x + 1, y + 2, 4, 5); bx('#ffffff', x + 1, y + 2, 1, 2);
}
function nest(eggs, done) {
  const N = NEST(), n = { x: N.x - 21, y: N.top, w: 42, h: 14 }, hb = N.top - 12, ink = '#2a2433';
  g.save();
  bx(ink, n.x + n.w / 2 - 1, hb - 2, 3, n.y - hb + 4); bx('#c9b48a', n.x + n.w / 2, hb - 2, 1, n.y - hb + 4);
  const drawn = Math.min(eggs, 5), startX = n.x + n.w / 2 - drawn * 3.5;
  for (let i = 0; i < drawn; i++) nestEgg(Math.round(startX + i * 7), n.y - 4 + (i % 2 ? 1 : 0));
  [[0, '#a8733c'], [1, '#8a5a2b'], [2, '#a8733c'], [3, '#6b4423'], [5, '#8a5a2b']].forEach(([inset, color], y) => {
    const r = { x: n.x + inset, y: n.y + 2 + y * 2, w: n.w - inset * 2, h: 2 };
    bx(ink, r.x - 1, r.y, r.w + 2, r.h); bx(color, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
    for (let x = r.x + ((y * 3) % 5) + 1; x < r.x + r.w - 2; x += 6) bx('#c99a5e', x, r.y + 0.5, 2, 1);
  });
  bx(ink, n.x + 5, n.y + 12, n.w - 10, 1); bx('#6b4423', n.x - 3, n.y + 1, 3, 1); bx('#6b4423', n.x + n.w, n.y + 3, 3, 1);
  const s = `${done} done`; g.font = `700 ${X(10.5)}px Inter`; const w = Math.ceil(g.measureText(s).width / PT) + 14, bxl = n.x + n.w / 2 - w / 2, by = n.y + n.h + 3;
  g.fillStyle = ink; rrect(X(bxl), X(by), X(w), X(16), X(8)); g.fill();
  g.fillStyle = '#fff7e6'; g.textBaseline = 'top'; g.fillText(s, X(bxl + 7), X(by + 1.5));
  g.restore();
}
// A bird's own colours: a light wash of its feathers and its strongest colour (Stage.swift bubbleLook, from the kit).
function toned(hex, amount) {
  const v = parseInt(hex.slice(1), 16), c = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((u) => { const x = u / 255; return Math.round(255 * (amount >= 0 ? x + (1 - x) * amount : x * (1 + amount))); });
  return '#' + c.map((u) => u.toString(16).padStart(2, '0')).join('');
}
function bubbleLook(kind) {
  const fixed = { chicken: ['#fde4df', '#b8342a'], flamingo: ['#fde6ee', '#b84d76'], duck: ['#fff0d4', '#b5650c'], phoenix: ['#fff3c4', '#c2337a'] };
  if (fixed[kind]) return { bg: fixed[kind][0], ink: fixed[kind][1] };
  const S = PerchBirds.SPECIES[kind], counts = {};
  for (const row of S.grid) for (const ch of row) if (!'.kwsec'.includes(ch)) counts[ch] = (counts[ch] || 0) + 1;
  const main = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0], strong = (main && S.pal[main]) || '#2a2433';
  return { bg: toned(strong, 0.82), ink: toned(strong, -0.25) };
}

// ---- the "+N" chip at the perch tip: #2a2433, radius 5, 15 tall, its top 22 above the perch line
function plusChip(len, n) {
  if (n <= 0) return; const G = homeGeo(HOME, len), x = X(G.x0W + 4), top = X(PERCH_Y - 22), s = `+${n}`;
  g.save(); g.font = `700 ${X(10)}px Inter`; const w = g.measureText(s).width + X(10), h = X(15);
  g.fillStyle = '#2a2433'; rrect(x - w / 2, top, w, h, X(5)); g.fill(); g.fillStyle = '#fff7e6'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, top + h / 2 + X(0.5)); g.restore();
}

// ---- the needs-you flight: out of the door, 14% of the remaining distance per frame (30 fps), wobble ±6/±4; the hop (3 pt)
// and the blinking "!" come from the bird's own drawing (mood "needs")
const WAIT = { x: 735, y: 16 + 0.42 * 940 };
function needsPos(T, t0, slot = 0, back = null) {
  const d = DOOR(), tx = WAIT.x + slot * 110, ty = WAIT.y;
  const e = 1 - Math.pow(0.86, Math.max(0, (T - t0) * 30));
  const ph = slot * 1.7, on = Math.min(1, Math.max(0, (T - t0 - 0.6) / 0.5));
  let x = d.x + (tx - d.x) * e + Math.sin((T + ph) * 2 * Math.PI / 1.6) * 6 * on;
  let y = d.y + (ty - d.y) * e + Math.sin((T + ph) * 2 * Math.PI / 1.1) * 4 * on;
  if (back) { const k = 1 - Math.pow(0.86, Math.max(0, (T - back.t) * 30)); x = x + (back.x - x) * k; y = y + (back.y - y) * k; }
  return { x, y, e };
}

// ---- the sign under the perch is the app's own; its words are one of three fixed lines
const SIGN_LINES = { q: 'Has a question for you.', plan: 'Wants your OK on a plan.', ok: 'Needs your OK.' };

// ---- the card from tapping a flying bird
function hexMix(h, k, to) { const n = parseInt(h.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (to - v) * k)); return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join(''); }
function card(birdXPt, birdTopPt, name, body, kind, hoverBtn = 0) {
  const L = bubbleLook(kind), wash = L.bg, ink = L.ink;
  g.save(); g.font = `400 ${X(12)}px Inter`;
  const ls = wrapWords(body, X(232 - 20), `400 ${X(12)}px Inter`).slice(0, 3), w = X(232), h = X(74) + ls.length * X(15.3);
  const x0 = Math.round(X(birdXPt) - w / 2), y1 = X(birdTopPt - 8), y0 = Math.round(y1 - h), n = X(2);
  const shape = (o, c) => { g.fillStyle = c; g.fillRect(x0 + n - o, y0 - o, w - 2 * n + 2 * o, h + 2 * o); g.fillRect(x0 - o, y0 + n - o, w + 2 * o, h - 2 * n + 2 * o); };
  shape(X(2), ink); shape(0, wash);
  const tx = X(birdXPt); g.fillStyle = ink; g.fillRect(tx - X(3) - X(2), y0 + h, X(6) + X(4), X(3) + X(2)); g.fillRect(tx - X(1) - X(2), y0 + h + X(3), X(2) + X(4), X(5) + X(1));
  g.fillStyle = wash; g.fillRect(tx - X(3), y0 + h - X(0.1), X(6), X(3)); g.fillRect(tx - X(1), y0 + h + X(2.9), X(2), X(5) - X(1));
  g.textBaseline = 'top'; g.font = `700 ${X(12)}px Inter`; g.fillStyle = ink; const nm = name.length > 18 ? name.slice(0, 17) + '…' : name; g.fillText(`${nm} needs you`, x0 + X(10), y0 + X(9));
  g.font = `400 ${X(12)}px Inter`; g.fillStyle = '#2a2433'; ls.forEach((l, k) => g.fillText(l, x0 + X(10), y0 + X(29) + k * X(15.3)));
  g.font = `700 ${X(12)}px Inter`; const bw = g.measureText('Take me there').width + X(22), bh = X(26), bx = x0 + X(10), by = y0 + h - X(10) - bh;
  g.fillStyle = hoverBtn ? hexMix(ink, 0.15, 0) : ink; rrect(bx, by, bw, bh, X(5)); g.fill(); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText('Take me there', bx + X(11), by + bh / 2 + X(0.5));
  g.restore();
  return { btn: { x: (bx + bw / 2) / PT, y: (by + bh / 2) / PT } };
}

// ---- the macOS pointer (arrow), 2x
function macCursor(xPt, yPt, press = 0) {
  const x = X(xPt), y = X(yPt), s = 1.9 * (press > 0 && press < 1 ? 0.92 : 1);
  g.save(); g.translate(x, y); g.scale(s, s);
  g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 23.5); g.lineTo(5.6, 18.2); g.lineTo(9.4, 27.2); g.lineTo(13.2, 25.6); g.lineTo(9.5, 16.8); g.lineTo(17, 16.8); g.closePath();
  g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 5; g.shadowOffsetY = 1.5; g.fillStyle = '#fff'; g.fill(); g.shadowColor = 'transparent';
  g.beginPath(); g.moveTo(1.6, 3.6); g.lineTo(1.6, 19.8); g.lineTo(5.9, 15.8); g.lineTo(9.9, 25); g.lineTo(11.3, 24.4); g.lineTo(7.4, 15.2); g.lineTo(13.2, 15.2); g.closePath(); g.fillStyle = '#000'; g.fill();
  g.restore();
}
// A mouse path: eased with a slight overshoot and curve, like a hand.
function mouse(T, keys) { // keys: [t, x, y]
  if (T <= keys[0][0]) return { x: keys[0][1], y: keys[0][2] };
  for (let i = 1; i < keys.length; i++) {
    const [t1, x1, y1] = keys[i], [t0, x0, y0] = keys[i - 1];
    if (T < t1) { const k = (T - t0) / (t1 - t0), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2, bend = Math.sin(Math.PI * k) * 0.06; return { x: x0 + (x1 - x0) * e - (y1 - y0) * bend, y: y0 + (y1 - y0) * e + (x1 - x0) * bend }; }
  }
  const l = keys[keys.length - 1]; return { x: l[1], y: l[2] };
}

// ---- working moods cycle every 2.6 s: working, working, peck, working, hum (each bird offset)
function workMood(T, off) { return ['working', 'working', 'peck', 'working', 'hum'][Math.floor((T + off) / 2.6) % 5]; }
// "On it" for 2.5 s: happy eyes, flapping, a 4 pt hop every 0.67 s
function onitHop(T, t0, off) { const u = T - t0; if (u < 0 || u > 2.5) return 0; const ph = ((u + off) / 0.67) % 1; return 4 * Math.max(0, Math.sin(ph * Math.PI)); }

// ---- the chats of the made-up project (bird kind, name, colour, app)
const CH = {
  rem: { kind: 'flamingo', name: 'Reminders', c: '#b84d76', app: 'claude' },
  api: { kind: 'penguin', name: 'Streak API', c: '#3d5a80', app: 'claude' },
  onb: { kind: 'cardinal', name: 'Onboarding', c: '#d8322f', app: 'codex' },
  tst: { kind: 'owl', name: 'Test suite', c: '#8a6a4a', app: 'gemini' },
  wid: { kind: 'parrot', name: 'Widget', c: '#2f7a3e', app: 'cursor' },
  syn: { kind: 'duck', name: 'Sync fix', c: '#b5650c', app: 'claude' },
  pay: { kind: 'robin', name: 'Paywall', c: '#c0562a', app: 'codex' },
  ico: { kind: 'canary', name: 'App icons', c: '#c9a21a', app: 'codex' },
  // nappers from earlier this week
  n1: { kind: 'turkey', name: 'Analytics', c: '#a0602b' }, n2: { kind: 'hen', name: 'Dark mode', c: '#a36d3c' },
  n3: { kind: 'bluejay', name: 'Onboarding copy', c: '#2f5fae' }, n4: { kind: 'kiwi', name: 'Settings', c: '#6e5238' },
};

// Draw the whole perch for a list of birds { id, mood, x, hop, hidden }.
function drawPerch(len, birds, o = {}) {
  perchScene({ home: HOME, perchLen: len, working: o.working ?? true, needs: !!o.needs, n: nFit(len), eggs: 0,
    birds: birds.map((b, i) => ({ kind: CH[b.id].kind, mood: b.mood, x: b.x, hop: b.hop ?? 0, hidden: b.hidden, helpers: b.helpers ?? 0, dt: b.dt ?? i * 0.37 })),
    sign: o.sign, scroll: o.scroll });
}

// The "You" bird by the chat box (the open chat's bird, a flyer, 48 pt). Busy: it drifts sin(t / 1.6) * 40 (Stage); otherwise still.
const CHATBOX = { claude: { x: 1380, y: 880 }, codex: { x: 1380, y: 804 } };
function youX(T, base, busy) { return base.x + (busy ? Math.sin((T + 40) / 1.6) * 40 : 0); }
function youBird(T, id, words, o = {}) {
  const base = o.at ?? CHATBOX.claude, mood = o.mood ?? workMood(T, 0.9), busy = !['waiting', 'idle'].includes(mood);
  const x = o.x ?? youX(T, base, busy), feet = o.y ?? base.y;
  birdAt(CH[id].kind, mood, T, x, feet, 48, o.flip ?? false);
  if (o.label !== false) placard(x, feet - 60, 'You · ' + CH[id].name, words);
  return { x, y: feet };
}
