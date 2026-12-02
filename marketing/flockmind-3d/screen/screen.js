// Flockmind 3D style test: what the laptop screen shows, frame by frame (16:10, 3840x2400).
// A night desktop of our own design (wallpaper, menu bar, an editor with an agent at work), and Flockmind's home
// sliding out on the right edge with the birds landing at their laptops. Every bird, the house, the perch, the label
// and the sign are drawn by the app's own code (../../flockagents/src/app-core.js + app-ui.js, extracted verbatim
// from the preview page). The helpers below (freeze, birdImage, drawBird, pxAt, perchScene) are copied from the 2D
// film (../../flockagents/src/film.js) so both films draw the birds the same way.
'use strict';
const cv = document.getElementById('c');
const g = cv.getContext('2d');
const W = cv.width, H = cv.height;
const UI = makeAppUI();
let NOW = 0; // ms: the clock the app's drawing code reads
performance.now = () => NOW;
let TL = null; // the shared timeline (../timeline.json), loaded in ready()

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const easeOut = (k) => 1 - Math.pow(1 - k, 3);
const backOut = (k, s = 1.4) => 1 + (s + 1) * Math.pow(k - 1, 3) + s * Math.pow(k - 1, 2);

// ---------------------------------------------------------------- the desktop, in points (Z = 2.5 px per point)
const SCR = { w: 1536, h: 960 };
let HOME_X = SCR.w - 64; const HOME_REST = SCR.w - 64, PERCH_Y = 372, LEN = 224;
let cam = { Z: 2.5, px: 0, py: 0 };
// Flockmind's home is drawn at the app's large bird size (1.5x), anchored to the right edge of the screen.
const HOME_Z = 3.75, HOME_SCREEN_Y = Math.round(PERCH_Y * 2.5);
const sx = (wx) => Math.round(wx * cam.Z) - cam.px;
const sy = (wy) => Math.round(wy * cam.Z) - cam.py;
const P = (v) => v * cam.Z;
function rrect(x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }

function wallpaper() {
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#1d2547'); gr.addColorStop(0.3, '#3d4c86'); gr.addColorStop(0.62, '#8f7fae'); gr.addColorStop(0.86, '#d99d97'); gr.addColorStop(1, '#f1bd93');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // soft hills of light, so the wallpaper has depth (our own design)
  const hill = (cx, cy, rx, ry, c0, c1) => { g.save(); g.translate(sx(cx), sy(cy)); g.scale(1, ry / rx); const r = g.createRadialGradient(0, 0, 0, 0, 0, P(rx)); r.addColorStop(0, c0); r.addColorStop(1, c1); g.fillStyle = r; g.beginPath(); g.arc(0, 0, P(rx), 0, 7); g.fill(); g.restore(); };
  hill(1260, 210, 520, 380, 'rgba(150,170,255,.20)', 'rgba(150,170,255,0)');
  hill(300, 1000, 900, 300, 'rgba(255,190,150,.35)', 'rgba(255,190,150,0)');
  hill(1300, 1080, 700, 330, 'rgba(255,214,170,.30)', 'rgba(255,214,170,0)');
  // a few faint stars in the dark top
  g.fillStyle = 'rgba(255,255,255,.55)';
  for (let i = 0; i < 70; i++) { const x = (i * 977) % SCR.w, y = 30 + ((i * 431) % 260), r = 0.5 + ((i * 7) % 3) * 0.35; g.globalAlpha = 0.25 + ((i * 13) % 5) / 8; g.beginPath(); g.arc(sx(x), sy(y), P(r), 0, 7); g.fill(); }
  g.globalAlpha = 1;
}

// ---------------------------------------------------------------- the editor: a generic dark code editor with an agent running in its terminal
const MONO = (pt, w = 400) => `${w} ${P(pt)}px "JetBrains Mono", monospace`;
const SANS = (pt, w = 500) => `${w} ${P(pt)}px Inter, sans-serif`;
const C = { kw: '#c792ea', str: '#c3e88d', fn: '#82aaff', com: '#5f6b8a', num: '#f78c6c', type: '#ffcb6b', txt: '#d6deeb', punc: '#89ddff' };
const CODE = [
  'import { cookies } from "next/headers";',
  'import { redirect } from "next/navigation";',
  'import { verifySession } from "./tokens";',
  '',
  'export async function requireUser(next: string) {',
  '  const token = (await cookies()).get("session")?.value;',
  '  const user = token ? await verifySession(token) : null;',
  '  if (!user) {',
  '    // keep where they were going, never loop back to /login',
  '    const target = next.startsWith("/login") ? "/" : next;',
  '    redirect(`/login?next=${encodeURIComponent(target)}`);',
  '  }',
  '  return user;',
  '}',
  '',
  'export function signOut() {',
  '  return clearSession({ everywhere: false });',
];
const KW = new Set(['import', 'from', 'export', 'async', 'function', 'const', 'await', 'if', 'return', 'null', 'false', 'true']);
function codeLine(text, x, y) {
  if (text.trim().startsWith('//')) { g.fillStyle = C.com; g.fillText(text, x, y); return; }
  const re = /("[^"]*"|`[^`]*`|\b[A-Za-z_]\w*\b|\d+|[^\sA-Za-z_\d"`]+|\s+)/g;
  let m, cx = x;
  while ((m = re.exec(text))) {
    const tok = m[0];
    let c = C.txt;
    if (tok[0] === '"' || tok[0] === '`') c = C.str;
    else if (KW.has(tok)) c = C.kw;
    else if (/^\d/.test(tok)) c = C.num;
    else if (tok === 'string') c = C.type;
    else if (/^[A-Za-z_]/.test(tok) && text[m.index + tok.length] === '(') c = C.fn;
    else if (/^[^\w\s]/.test(tok)) c = C.punc;
    g.fillStyle = c; g.fillText(tok, cx, y); cx += g.measureText(tok).width;
  }
}
// The terminal: an agent at work on the sign-in bug (lines arrive over time; the spinner turns).
const TERM = [
  [0, 'path', '~/pocket-planner', ' on main'],
  [0, 'ask', '› ', 'fix the sign-in redirect loop and add a test'],
  [0, 'dot', '● ', 'Read src/auth/session.ts'],
  [0, 'dot', '● ', 'Found it: /login sent people back to /login'],
  [0, 'dot', '● ', 'Update src/auth/session.ts', '  +6 −2'],
  [0, 'dot', '● ', 'Write tests/session.test.ts'],
  [90, 'run', '', 'Running tests'],
];
const TABS = [['sign-in', '#b8342a'], ['plan', '#a0602b'], ['main', '#a3201f'], ['posts', '#3d5a80']];
function editor(f) {
  const x = sx(30), y = sy(46), w = P(1010), h = P(872), r = P(12);
  g.save(); g.shadowColor = 'rgba(5,8,20,.55)'; g.shadowBlur = P(34); g.shadowOffsetY = P(10);
  rrect(x, y, w, h, r); g.fillStyle = '#1b1e2b'; g.fill(); g.restore();
  g.save(); rrect(x, y, w, h, r); g.clip();
  // title bar
  g.fillStyle = '#232738'; g.fillRect(x, y, w, P(34)); g.fillStyle = '#2d3247'; g.fillRect(x, y + P(34), w, P(1));
  for (let k = 0; k < 3; k++) { g.fillStyle = ['#e0675a', '#e3b04b', '#5fbf6a'][k]; g.globalAlpha = 0.85; g.beginPath(); g.arc(x + P(20 + k * 20), y + P(17), P(6), 0, 7); g.fill(); }
  g.globalAlpha = 1; g.fillStyle = '#9aa3bd'; g.font = SANS(12.5, 600); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('pocket-planner — session.ts', x + w / 2, y + P(17.5)); g.textAlign = 'left';
  // sidebar: the file tree
  const sbw = P(212); g.fillStyle = '#171a26'; g.fillRect(x, y + P(35), sbw, h); g.fillStyle = '#262a3b'; g.fillRect(x + sbw, y + P(35), P(1), h);
  g.font = SANS(11, 700); g.fillStyle = '#6f7894'; g.fillText('POCKET-PLANNER', x + P(18), y + P(58));
  const tree = [[0, '▾ src', 0], [1, '▾ auth', 0], [2, 'session.ts', 1], [2, 'tokens.ts', 0], [2, 'oauth.ts', 0], [1, '▸ app', 0], [1, '▸ lib', 0], [0, '▾ tests', 0], [1, 'session.test.ts', 0], [0, 'package.json', 0], [0, 'README.md', 0]];
  g.font = SANS(12.5, 500);
  tree.forEach(([d, name, sel], i) => {
    const ty = y + P(84 + i * 24);
    if (sel) { g.fillStyle = '#2b3150'; g.fillRect(x, ty - P(11), sbw, P(22)); }
    g.fillStyle = sel ? '#e9edf7' : '#a8b0c6'; g.fillText(name, x + P(18 + d * 14), ty);
  });
  // tabs
  const cx0 = x + sbw + P(1); g.fillStyle = '#1f2232'; g.fillRect(cx0, y + P(35), w, P(32));
  g.fillStyle = '#1b1e2b'; g.fillRect(cx0, y + P(35), P(150), P(32)); g.fillStyle = '#e3b04b'; g.fillRect(cx0, y + P(35), P(150), P(2));
  g.font = SANS(12.5, 600); g.fillStyle = '#e9edf7'; g.fillText('session.ts', cx0 + P(16), y + P(52)); g.fillStyle = '#8a93ad'; g.fillText('session.test.ts', cx0 + P(170), y + P(52));
  // code
  const top = y + P(92), lh = P(21.5);
  g.font = MONO(13.5);
  CODE.forEach((line, i) => {
    const ly = top + i * lh;
    if (i === 9) { g.fillStyle = 'rgba(95,191,106,.10)'; g.fillRect(cx0, ly - lh / 2, w, lh); g.fillStyle = '#5fbf6a'; g.fillRect(cx0 + P(2), ly - lh / 2, P(3), lh); }
    g.fillStyle = '#4b5372'; g.textAlign = 'right'; g.fillText(String(i + 1), cx0 + P(40), ly); g.textAlign = 'left';
    codeLine(line, cx0 + P(58), ly);
  });
  // the text cursor, blinking
  if (Math.floor(f / 16) % 2 === 0) { g.fillStyle = '#e9edf7'; g.font = MONO(13.5); g.fillRect(cx0 + P(58) + g.measureText('  return user;').width + P(1), top + 12 * lh - P(9), P(2), P(18)); }
  // terminal panel
  const ty0 = y + P(468); g.fillStyle = '#151824'; g.fillRect(cx0, ty0, w, h); g.fillStyle = '#2a2f44'; g.fillRect(cx0, ty0, w, P(1));
  g.font = SANS(12, 700); g.fillStyle = '#c9d1e6'; g.fillText('TERMINAL', cx0 + P(18), ty0 + P(20));
  let tx = cx0 + P(110);
  TABS.forEach(([name, c], i) => {
    g.font = SANS(12, 600); const tw = g.measureText(name).width + P(34);
    if (i === 0) { g.fillStyle = '#232842'; rrect(tx, ty0 + P(8), tw, P(24), P(6)); g.fill(); }
    g.fillStyle = c; g.beginPath(); g.arc(tx + P(12), ty0 + P(20), P(4), 0, 7); g.fill();
    g.fillStyle = i === 0 ? '#e9edf7' : '#8a93ad'; g.fillText(name, tx + P(22), ty0 + P(20.5)); tx += tw + P(8);
  });
  g.font = MONO(13.5); const tl = P(24); let ly = ty0 + P(60);
  for (const [at, kind, a, b, c] of TERM) {
    if (f < at) continue;
    let lx = cx0 + P(20);
    const put = (s, col) => { g.fillStyle = col; g.fillText(s, lx, ly); lx += g.measureText(s).width; };
    if (kind === 'path') { put(a, '#82aaff'); put(b, '#6f7894'); }
    else if (kind === 'ask') { put(a, '#e3b04b'); put(b, '#e9edf7'); }
    else if (kind === 'dot') { put(a, '#5fbf6a'); put(b, '#c9d1e6'); if (c) put(c, '#5fbf6a'); }
    else if (kind === 'run') {
      const spin = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'[Math.floor(f / 2) % 10];
      put(spin + ' ', '#e3b04b'); put(b + '…', '#e3b04b'); put('  ' + Math.min(38, 21 + Math.floor((f - at) / 3)) + ' passed', '#6f7894');
    }
    ly += tl;
  }
  g.restore();
}

// ---------------------------------------------------------------- the menu bar (our own design) with Flockmind's little bird
function menuBar(f, status) {
  const h = P(28);
  g.fillStyle = 'rgba(14,16,30,.62)'; g.fillRect(0, 0, W, h); g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, h - 1, W, 1);
  g.textBaseline = 'middle'; const my = h / 2 + 1;
  // a plain round glyph, then the app's menus
  g.strokeStyle = '#eef1f8'; g.lineWidth = P(1.6); g.beginPath(); g.arc(sx(24), my, P(6.5), 0, 7); g.stroke(); g.fillStyle = '#eef1f8'; g.beginPath(); g.arc(sx(24), my, P(2.4), 0, 7); g.fill();
  let x = sx(46); g.font = SANS(13.5, 700); g.fillStyle = '#f2f4fa'; g.fillText('Editor', x, my); x += g.measureText('Editor').width + P(20);
  g.font = SANS(13.5, 500); g.fillStyle = '#dfe3ee';
  for (const m of ['File', 'Edit', 'Selection', 'View', 'Go', 'Terminal', 'Help']) { g.fillText(m, x, my); x += g.measureText(m).width + P(19); }
  // right side: time, battery, wifi, then Flockmind
  g.textAlign = 'right'; g.font = SANS(13.5, 600); g.fillStyle = '#f2f4fa'; const right = sx(SCR.w - 16); g.fillText('Wed 11:48 PM', right, my);
  const bx = right - g.measureText('Wed 11:48 PM').width - P(46);
  g.strokeStyle = '#eef1f8'; g.lineWidth = P(1.2); rrect(bx, my - P(5.5), P(24), P(11), P(3)); g.stroke(); g.fillStyle = '#eef1f8'; g.fillRect(bx + P(2), my - P(3.5), P(15), P(7)); g.fillRect(bx + P(25), my - P(2.2), P(1.6), P(4.4));
  const wx = bx - P(22); g.lineWidth = P(1.7); g.lineCap = 'round';
  for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(wx, my + P(5), P(3.5 + k * 3.6), -Math.PI * 0.75, -Math.PI * 0.25); g.stroke(); }
  if (status) {
    const tx = wx - P(24); g.font = SANS(13.5, 600); g.fillStyle = '#f2f4fa'; g.fillText(status, tx, my);
    const tw = g.measureText(status).width;
    drawBird({ kind: 'chicken', mood: 'still', t: NOW / 1000, cx: tx - tw - P(10), feetY: h - P(3), U: 2 });
  }
  g.textAlign = 'left';
}

// ---------------------------------------------------------------- birds: the app's birdSvg, frozen at time t (from film.js)
const IMGS = new Map(); let PENDING = [];
function svgImage(svg) {
  let im = IMGS.get(svg);
  if (!im) { im = new Image(); im._p = new Promise((r) => { im.onload = r; im.onerror = r; }); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); IMGS.set(svg, im); }
  if (!im.complete || !im.naturalWidth) { PENDING.push(im._p); return null; }
  return im;
}
const parser = new DOMParser(), ser = new XMLSerializer();
function freeze(svg, t) {
  const doc = parser.parseFromString(svg, 'image/svg+xml');
  for (const a of [...doc.querySelectorAll('animate, animateTransform')]) {
    const vals = a.getAttribute('values').split(';'), dur = parseFloat(a.getAttribute('dur'));
    const i = Math.min(vals.length - 1, Math.floor((((t % dur) + dur) % dur) / dur * vals.length));
    const p = a.parentNode;
    if (a.localName === 'animate') p.setAttribute('opacity', vals[i]); else p.setAttribute('transform', `translate(${vals[i].trim().split(/\s+/).join(',')})`);
    a.remove();
  }
  return ser.serializeToString(doc);
}
function birdImage(kind, mood, eggs, helpers, t, U, vb = [0, -4, 68, 34]) {
  const svg = PerchBirds.birdSvg(kind, mood, eggs, helpers, true).replace('viewBox="0 0 68 30"', `viewBox="${vb.join(' ')}" width="${vb[2] * U}" height="${vb[3] * U}"`);
  return svgImage(freeze(svg, t));
}
function drawBird({ kind, mood = 'working', eggs = 0, helpers = 0, t = 0, cx, feetY, U, alpha = 1 }) {
  const im = birdImage(kind, mood, eggs, helpers, t, U); if (!im) return;
  g.save(); g.globalAlpha = alpha; g.imageSmoothingEnabled = false;
  g.drawImage(im, Math.round(cx - 13 * U), Math.round(feetY - 32 * U)); g.restore();
}

// ---------------------------------------------------------------- the home, perch, labels and rolled-up sign (perchScene from film.js)
const FLOCK = UI.flock; // COO (turkey), This chat (chicken), Main (cardinal), Marketing (penguin)
const slotX = (perchLen, n, i) => HOME_X - perchLen + 30 + i * (perchLen - 50) / (n - 1 + 0.3);
function pxAt(hx, hy, Pp) {
  return (x, y, c, w = 1, h = 1) => {
    const X0 = Math.round(hx + x * Pp), Y0 = Math.round(hy + y * Pp);
    let X1 = Math.round(hx + (x + w) * Pp), Y1 = Math.round(hy + (y + h) * Pp);
    if (X1 <= X0) X1 = X0 + 1; if (Y1 <= Y0) Y1 = Y0 + 1;
    g.fillStyle = c; g.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
  };
}
function perchScene(o) {
  const Z = cam.Z, T = PERCHES[o.home], Pp = 2 * Z, K = 0.625 * Z, U = Math.round(1.6 * Z);
  const hx = sx(HOME_X), perchY = sy(PERCH_Y), hy = perchY - T.y * Pp;
  const perchL = Math.round(o.perchLen * Z), x1 = hx + T.x * Pp, x0 = x1 - perchL - T.x * Pp;
  const st = { working: o.working, needs: !!o.needs };
  if (o.perchLen > 0) { g.save(); g.translate(x1, perchY); g.scale(K, K); T.beam(g, -(x1 - x0) / K, 0, 0, NOW, st); g.restore(); }
  g.imageSmoothingEnabled = false;
  HOMES[o.home].draw(pxAt(hx, hy, Pp), { t: NOW, working: o.working, needs: !!o.needs, eggs: o.eggs ?? 1 });
  const n = o.birds.length, slots = o.birds.map((_, i) => sx(slotX(o.perchLen, n, i)));
  const feet = perchY - 3 * Z;
  o.birds.forEach((b, i) => {
    if (b.hidden) return;
    const cx = b.at ? sx(b.at.x) : slots[i], fy = (b.at ? sy(b.at.y) : feet) + (b.dip ?? 0) * U;
    drawBird({ kind: b.kind, mood: b.mood ?? 'working', eggs: b.eggs ?? 0, helpers: b.helpers ?? 0, t: NOW / 1000 + (b.dt ?? i * 0.37), cx, feetY: fy, U });
  });
  UI.set(g, Z); UI.setBattery(null);
  const look = UI.LOOK[o.home];
  o.birds.forEach((b, i) => {
    if (b.hidden || b.at || !b.you) return;
    const text = b.short, name = 'You · ' + b.name;
    const headTop = perchY - 34 * Z, top = headTop - 10;
    const pop = b.pop == null ? 1 : easeOut(clamp(b.pop));
    if (pop <= 0) return;
    g.save(); g.translate(0, Math.round((1 - pop) * 14 * Z)); g.globalAlpha = pop;
    UI.label(slots[i], top, headTop, name, text, look, 'placard', '', b.c);
    g.restore();
  });
  // the sign, rolled up as a little scroll under the perch
  if (o.perchLen > 60) {
    const rope = HOMES[o.home].rope, rw = 70 * Z, rx = Math.round((x0 + x1) / 2 - rw / 2), ry = perchY + 18;
    if (rope) { g.fillStyle = rope; g.fillRect(rx + 8, perchY + 6, 2, ry - perchY - 6); g.fillRect(rx + rw - 10, perchY + 6, 2, ry - perchY - 6); }
    g.fillStyle = '#2a2433'; g.fillRect(rx - 3, ry - 1, rw + 6, 10); g.fillStyle = look.edge === '#2a2433' ? look.trim : look.edge; g.fillRect(rx, ry + 1, rw, 6); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(rx, ry + 1, rw, 2);
    g.fillStyle = '#2a2433'; g.fillRect(rx - 7, ry - 3, 5, 14); g.fillRect(rx + rw + 2, ry - 3, 5, 14);
    g.fillStyle = look.trim; g.fillRect(rx + rw / 2 - 4, ry + 9, 8, 5); g.fillStyle = '#2a2433'; g.fillRect(rx + rw / 2 - 1, ry + 14, 2, 4);
  }
}

// ---------------------------------------------------------------- the home sliding out, the birds landing
function home(f) {
  const A = TL.screen;
  if (f < A.homeIn) return;
  const kIn = seg(f, A.homeIn, A.homeIn + A.homeInDur);
  HOME_X = Math.round(lerp(SCR.w + 6, HOME_REST, backOut(kIn, 1.2)));
  const out = ease(seg(f, A.perchOut[0], A.perchOut[1]));
  const len = lerp(0, LEN, out);
  const n = 4;
  const birds = FLOCK.map((b, i) => ({ ...b, you: i === 1 }));
  birds.forEach((b, i) => {
    const t0 = A.birds[i], t1 = t0 + A.flight, k = seg(f, t0, t1);
    if (k <= 0) { b.hidden = true; return; }
    if (k < 1) {
      const e = ease(k), from = { x: HOME_X + 22, y: PERCH_Y - 64 }, to = { x: slotX(len, n, i), y: PERCH_Y - 3 };
      b.at = { x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e) - Math.sin(e * Math.PI) * (34 + i * 6) };
      b.mood = 'onit';
    } else {
      const s = f - t1; // frames since landing: a little dip, a beat of flapping, then to work
      b.dip = s < 2 ? 1 : 0;
      b.mood = s < 7 ? 'onit' : 'working';
      b.dt = i * 0.37 - (t1 + 7) / 30;
    }
  });
  const you = birds[1];
  you.pop = seg(f, A.youLabel, A.youLabel + 5);
  const keep = cam; cam = { Z: HOME_Z, px: Math.round(SCR.w * HOME_Z) - W, py: Math.round(PERCH_Y * HOME_Z) - HOME_SCREEN_Y };
  perchScene({ home: 'honey', perchLen: len, working: f >= A.birds[0], birds });
  cam = keep;
}

function draw(f) {
  NOW = f / TL.fps * 1000;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.imageSmoothingEnabled = true; g.clearRect(0, 0, W, H);
  HOME_X = HOME_REST;
  wallpaper();
  editor(f);
  home(f);
  const A = TL.screen;
  const working = A.birds.filter((t) => f >= t + A.flight + 7).length;
  menuBar(f, working ? `${working} working` : null);
}

window.SCREEN = {
  async ready(timeline) {
    TL = timeline;
    await Promise.all([document.fonts.load('700 50px Inter'), document.fonts.load('800 20px Inter'), document.fonts.load('500 20px Inter'), document.fonts.load('20px "JetBrains Mono"'),
      document.fonts.load('700 11px Silkscreen'), document.fonts.load('26px VT323')]);
    return { W, H };
  },
  async frame(f) {
    for (let k = 0; k < 8; k++) { PENDING = []; draw(f); if (!PENDING.length) break; await Promise.all(PENDING); }
    return cv.toDataURL('image/png');
  },
};
