// Flockmind 3D film: the laptop's desktop, drawn through a camera. Shared by the style test (screen.js) and the film (film.js).
// Every bird, house, perch, label, sign and knocked-out bird is drawn by the app's own code (../../flockagents/src/app-core.js
// and app-ui.js, extracted verbatim from the preview page). freeze/birdImage/drawBird/pxAt/perchScene come from the 2D film
// (../../flockagents/src/film.js) so the birds behave exactly as in the app. The desktop itself (wallpaper, editor, menu bar)
// is our own design.
'use strict';
const UI = makeAppUI();
let g = null;                 // the 2D context being drawn into
let NOW = 0;                  // ms: the clock the app's drawing code reads
performance.now = () => NOW;

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const easeOut = (k) => 1 - Math.pow(1 - k, 3);
const backOut = (k, s = 1.4) => 1 + (s + 1) * Math.pow(k - 1, 3) + s * Math.pow(k - 1, 2);

// ---------------------------------------------------------------- the desktop's world, in points
const SCR = { w: 1536, h: 960 };
const HOME_SCALE = 1.5;        // Flockmind's home at the app's large bird size
const PERCH_Y = 372, LEN = 224;
let HOME_X = SCR.w - 64;       // in home space (scaled 1.5x about the screen's right edge at the perch line)
let cam = { Z: 2.5, px: 0, py: 0 };
let W = 3840, H = 2400;
const sx = (wx) => Math.round(wx * cam.Z) - cam.px;
const sy = (wy) => Math.round(wy * cam.Z) - cam.py;
const P = (v) => v * cam.Z;
function rrect(x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
// Put desktop point (wx, wy) at canvas pixel (fx, fy) with zoom Z.
function camera(Z, wx, wy, fx, fy) { cam = { Z, px: Math.round(wx * Z - fx), py: Math.round(wy * Z - fy) }; return cam; }
// Home space <-> desktop: the home is drawn 1.5x bigger, anchored at the screen's right edge on the perch line.
const homeToDesk = (x, y) => ({ x: SCR.w + (x - SCR.w) * HOME_SCALE, y: PERCH_Y + (y - PERCH_Y) * HOME_SCALE });
const deskToHome = (x, y) => ({ x: SCR.w + (x - SCR.w) / HOME_SCALE, y: PERCH_Y + (y - PERCH_Y) / HOME_SCALE });
function withHomeCam(fn) {
  const keep = cam, Zh = cam.Z * HOME_SCALE;
  cam = { Z: Zh, px: Math.round(SCR.w * Zh - (SCR.w * keep.Z - keep.px)), py: Math.round(PERCH_Y * Zh - (PERCH_Y * keep.Z - keep.py)) };
  try { return fn(); } finally { cam = keep; }
}

// ---------------------------------------------------------------- wallpaper (our own: a dusk sky)
function wallpaper() {
  const gr = g.createLinearGradient(0, sy(0), 0, sy(SCR.h));
  gr.addColorStop(0, '#1d2547'); gr.addColorStop(0.3, '#3d4c86'); gr.addColorStop(0.62, '#8f7fae'); gr.addColorStop(0.86, '#d99d97'); gr.addColorStop(1, '#f1bd93');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const hill = (cx, cy, rx, ry, c0, c1) => { g.save(); g.translate(sx(cx), sy(cy)); g.scale(1, ry / rx); const r = g.createRadialGradient(0, 0, 0, 0, 0, P(rx)); r.addColorStop(0, c0); r.addColorStop(1, c1); g.fillStyle = r; g.beginPath(); g.arc(0, 0, P(rx), 0, 7); g.fill(); g.restore(); };
  hill(1260, 210, 520, 380, 'rgba(150,170,255,.20)', 'rgba(150,170,255,0)');
  hill(300, 1000, 900, 300, 'rgba(255,190,150,.35)', 'rgba(255,190,150,0)');
  hill(1300, 1080, 700, 330, 'rgba(255,214,170,.30)', 'rgba(255,214,170,0)');
  g.fillStyle = 'rgba(255,255,255,.55)';
  for (let i = 0; i < 70; i++) { const x = (i * 977) % SCR.w, y = 30 + ((i * 431) % 260), r = 0.5 + ((i * 7) % 3) * 0.35; g.globalAlpha = 0.25 + ((i * 13) % 5) / 8; g.beginPath(); g.arc(sx(x), sy(y), P(r), 0, 7); g.fill(); }
  g.globalAlpha = 1;
}

// ---------------------------------------------------------------- the editor: a generic dark code editor with agents in its terminal
const MONO = (pt, w = 400) => `${w} ${P(pt)}px "JetBrains Mono", monospace`;
const SANS = (pt, w = 500) => `${w} ${P(pt)}px Inter, sans-serif`;
const C = { kw: '#c792ea', str: '#c3e88d', fn: '#82aaff', com: '#5f6b8a', num: '#f78c6c', type: '#ffcb6b', txt: '#d6deeb', punc: '#89ddff' };
const CODE = [
  'import { cookies } from "next/headers";', 'import { redirect } from "next/navigation";', 'import { verifySession } from "./tokens";', '',
  'export async function requireUser(next: string) {', '  const token = (await cookies()).get("session")?.value;', '  const user = token ? await verifySession(token) : null;',
  '  if (!user) {', '    // keep where they were going, never loop back to /login', '    const target = next.startsWith("/login") ? "/" : next;',
  '    redirect(`/login?next=${encodeURIComponent(target)}`);', '  }', '  return user;', '}', '', 'export function signOut() {', '  return clearSession({ everywhere: false });',
];
const KW = new Set(['import', 'from', 'export', 'async', 'function', 'const', 'await', 'if', 'return', 'null', 'false', 'true']);
function codeLine(text, x, y) {
  if (text.trim().startsWith('//')) { g.fillStyle = C.com; g.fillText(text, x, y); return; }
  const re = /("[^"]*"|`[^`]*`|\b[A-Za-z_]\w*\b|\d+|[^\sA-Za-z_\d"`]+|\s+)/g;
  let m, cx = x;
  while ((m = re.exec(text))) {
    const tok = m[0]; let c = C.txt;
    if (tok[0] === '"' || tok[0] === '`') c = C.str; else if (KW.has(tok)) c = C.kw; else if (/^\d/.test(tok)) c = C.num;
    else if (tok === 'string') c = C.type; else if (/^[A-Za-z_]/.test(tok) && text[m.index + tok.length] === '(') c = C.fn; else if (/^[^\w\s]/.test(tok)) c = C.punc;
    g.fillStyle = c; g.fillText(tok, cx, y); cx += g.measureText(tok).width;
  }
}
// Terminal sessions, one per chat (tab colours match the birds).
const TABS = [['sign-in', '#b8342a'], ['plan', '#a0602b'], ['main', '#a3201f'], ['posts', '#3d5a80']];
const SESSIONS = {
  'sign-in': [['path', '~/pocket-planner', ' on main'], ['ask', '› ', 'fix the sign-in redirect loop and add a test'], ['dot', '● ', 'Read src/auth/session.ts'],
    ['dot', '● ', 'Found it: /login sent people back to /login'], ['dot', '● ', 'Update src/auth/session.ts', '  +6 −2'], ['dot', '● ', 'Write tests/session.test.ts'], ['run', 'Running tests']],
  posts: [['path', '~/pocket-planner', ' on main'], ['ask', '› ', 'draft three launch posts for the waitlist'], ['dot', '● ', 'Read docs/launch.md'], ['dot', '● ', 'Drafted posts for TikTok, Instagram and X'],
    ['q', '? ', 'Which launch date should the posts use: Friday or Monday?'], ['input', '› ', '']],
};
// e: { tab: 'sign-in'|'posts', run: { label, elapsed (s) } , typed: '' , dim: 0..1 }
function editor(f, e = {}) {
  const x = sx(30), y = sy(46), w = P(1010), h = P(872), r = P(12);
  g.save(); g.shadowColor = 'rgba(5,8,20,.55)'; g.shadowBlur = P(34); g.shadowOffsetY = P(10);
  rrect(x, y, w, h, r); g.fillStyle = '#1b1e2b'; g.fill(); g.restore();
  g.save(); rrect(x, y, w, h, r); g.clip();
  g.fillStyle = '#232738'; g.fillRect(x, y, w, P(34)); g.fillStyle = '#2d3247'; g.fillRect(x, y + P(34), w, P(1));
  for (let k = 0; k < 3; k++) { g.fillStyle = ['#e0675a', '#e3b04b', '#5fbf6a'][k]; g.globalAlpha = 0.85; g.beginPath(); g.arc(x + P(20 + k * 20), y + P(17), P(6), 0, 7); g.fill(); }
  g.globalAlpha = 1; g.fillStyle = '#9aa3bd'; g.font = SANS(12.5, 600); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('pocket-planner — session.ts', x + w / 2, y + P(17.5)); g.textAlign = 'left';
  const sbw = P(212); g.fillStyle = '#171a26'; g.fillRect(x, y + P(35), sbw, h); g.fillStyle = '#262a3b'; g.fillRect(x + sbw, y + P(35), P(1), h);
  g.font = SANS(11, 700); g.fillStyle = '#6f7894'; g.fillText('POCKET-PLANNER', x + P(18), y + P(58));
  const tree = [[0, '▾ src', 0], [1, '▾ auth', 0], [2, 'session.ts', 1], [2, 'tokens.ts', 0], [2, 'oauth.ts', 0], [1, '▸ app', 0], [1, '▸ lib', 0], [0, '▾ tests', 0], [1, 'session.test.ts', 0], [0, 'package.json', 0], [0, 'README.md', 0]];
  g.font = SANS(12.5, 500);
  tree.forEach(([d, name, sel], i) => { const ty = y + P(84 + i * 24); if (sel) { g.fillStyle = '#2b3150'; g.fillRect(x, ty - P(11), sbw, P(22)); } g.fillStyle = sel ? '#e9edf7' : '#a8b0c6'; g.fillText(name, x + P(18 + d * 14), ty); });
  const cx0 = x + sbw + P(1); g.fillStyle = '#1f2232'; g.fillRect(cx0, y + P(35), w, P(32));
  g.fillStyle = '#1b1e2b'; g.fillRect(cx0, y + P(35), P(150), P(32)); g.fillStyle = '#e3b04b'; g.fillRect(cx0, y + P(35), P(150), P(2));
  g.font = SANS(12.5, 600); g.fillStyle = '#e9edf7'; g.fillText('session.ts', cx0 + P(16), y + P(52)); g.fillStyle = '#8a93ad'; g.fillText('session.test.ts', cx0 + P(170), y + P(52));
  const top = y + P(92), lh = P(21.5); g.font = MONO(13.5);
  CODE.forEach((line, i) => {
    const ly = top + i * lh;
    if (i === 9) { g.fillStyle = 'rgba(95,191,106,.10)'; g.fillRect(cx0, ly - lh / 2, w, lh); g.fillStyle = '#5fbf6a'; g.fillRect(cx0 + P(2), ly - lh / 2, P(3), lh); }
    g.fillStyle = '#4b5372'; g.textAlign = 'right'; g.fillText(String(i + 1), cx0 + P(40), ly); g.textAlign = 'left'; codeLine(line, cx0 + P(58), ly);
  });
  if (Math.floor(f / 16) % 2 === 0) { g.fillStyle = '#e9edf7'; g.font = MONO(13.5); g.fillRect(cx0 + P(58) + g.measureText('  return user;').width + P(1), top + 12 * lh - P(9), P(2), P(18)); }
  // terminal
  const ty0 = y + P(468); g.fillStyle = '#151824'; g.fillRect(cx0, ty0, w, h); g.fillStyle = '#2a2f44'; g.fillRect(cx0, ty0, w, P(1));
  g.font = SANS(12, 700); g.fillStyle = '#c9d1e6'; g.fillText('TERMINAL', cx0 + P(18), ty0 + P(20));
  const active = e.tab ?? 'sign-in';
  let tx = cx0 + P(110);
  TABS.forEach(([name, c]) => {
    g.font = SANS(12, 600); const tw = g.measureText(name).width + P(34);
    if (name === active) { g.fillStyle = '#232842'; rrect(tx, ty0 + P(8), tw, P(24), P(6)); g.fill(); }
    g.fillStyle = c; g.beginPath(); g.arc(tx + P(12), ty0 + P(20), P(4), 0, 7); g.fill();
    g.fillStyle = name === active ? '#e9edf7' : '#8a93ad'; g.fillText(name, tx + P(22), ty0 + P(20.5)); tx += tw + P(8);
  });
  g.font = MONO(13.5); const tl = P(24); let ly = ty0 + P(60);
  for (const [kind, a, b, c] of SESSIONS[active] ?? []) {
    let lx = cx0 + P(20);
    const put = (s, col) => { g.fillStyle = col; g.fillText(s, lx, ly); lx += g.measureText(s).width; };
    if (kind === 'path') { put(a, '#82aaff'); put(b, '#6f7894'); }
    else if (kind === 'ask') { put(a, '#e3b04b'); put(b, '#e9edf7'); }
    else if (kind === 'dot') { put(a, '#5fbf6a'); put(b, '#c9d1e6'); if (c) put(c, '#5fbf6a'); }
    else if (kind === 'q') { put(a, '#e5483d'); put(b, '#ffffff'); }
    else if (kind === 'input') { put(a, '#e3b04b'); put(e.typed ?? '', '#e9edf7'); if (Math.floor(f / 14) % 2 === 0) { g.fillStyle = '#e9edf7'; g.fillRect(lx + P(1), ly - P(9), P(8), P(18)); } }
    else if (kind === 'run') {
      const run = e.run ?? {};
      const spin = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'[Math.floor(f / 2) % 10];
      if (run.elapsed != null) { const s = Math.floor(run.elapsed), mm = Math.floor(s / 60), ss = String(s % 60).padStart(2, '0'); put(spin + ' ', '#e3b04b'); put((run.label ?? 'Working') + '…', '#e3b04b'); put(`  ${mm}m ${ss}s`, '#6f7894'); }
      else { put(spin + ' ', '#e3b04b'); put(b + '…', '#e3b04b'); put('  ' + Math.min(38, 21 + Math.floor(f / 3) % 18) + ' passed', '#6f7894'); }
    }
    ly += tl;
  }
  g.restore();
}

// ---------------------------------------------------------------- the menu bar (our own design) with Flockmind's little bird
function menuBar(f, status) {
  const h = P(28), top = sy(0);
  g.fillStyle = 'rgba(14,16,30,.62)'; g.fillRect(0, top, W, h); g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, top + h - 1, W, 1);
  g.textBaseline = 'middle'; const my = top + h / 2 + 1;
  g.strokeStyle = '#eef1f8'; g.lineWidth = P(1.6); g.beginPath(); g.arc(sx(24), my, P(6.5), 0, 7); g.stroke(); g.fillStyle = '#eef1f8'; g.beginPath(); g.arc(sx(24), my, P(2.4), 0, 7); g.fill();
  let x = sx(46); g.font = SANS(13.5, 700); g.fillStyle = '#f2f4fa'; g.fillText('Editor', x, my); x += g.measureText('Editor').width + P(20);
  g.font = SANS(13.5, 500); g.fillStyle = '#dfe3ee';
  for (const m of ['File', 'Edit', 'Selection', 'View', 'Go', 'Terminal', 'Help']) { g.fillText(m, x, my); x += g.measureText(m).width + P(19); }
  g.textAlign = 'right'; g.font = SANS(13.5, 600); g.fillStyle = '#f2f4fa'; const right = sx(SCR.w - 16); g.fillText('Wed 11:48 PM', right, my);
  const bx = right - g.measureText('Wed 11:48 PM').width - P(46);
  g.strokeStyle = '#eef1f8'; g.lineWidth = P(1.2); rrect(bx, my - P(5.5), P(24), P(11), P(3)); g.stroke(); g.fillStyle = '#eef1f8'; g.fillRect(bx + P(2), my - P(3.5), P(15), P(7)); g.fillRect(bx + P(25), my - P(2.2), P(1.6), P(4.4));
  const wx = bx - P(22); g.lineWidth = P(1.7); g.lineCap = 'round';
  for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(wx, my + P(5), P(3.5 + k * 3.6), -Math.PI * 0.75, -Math.PI * 0.25); g.stroke(); }
  if (status) {
    const tx = wx - P(24); g.font = SANS(13.5, 600); g.fillStyle = status.alert ? '#ff7a6e' : '#f2f4fa'; g.fillText(status.text, tx, my);
    const tw = g.measureText(status.text).width;
    drawBird({ kind: 'chicken', mood: status.alert ? 'needs' : 'still', t: NOW / 1000, cx: tx - tw - P(10), feetY: top + h - P(3), U: Math.max(1, Math.round(cam.Z * 0.8)) });
  }
  g.textAlign = 'left';
}

// ---------------------------------------------------------------- birds: the app's birdSvg, frozen at time t (from film.js)
const IMGS = new Map(); let PENDING = [];
function svgImage(svg) {
  let im = IMGS.get(svg);
  if (!im) { im = new Image(); im._p = new Promise((r) => { im.onload = r; im.onerror = r; }); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); IMGS.set(svg, im); if (IMGS.size > 4000) IMGS.clear(); }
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
function drawKnockedOut(kind, cx, feetY, U) {
  const im = birdImage(kind, 'still', 0, 0, 0, U, [3, 4, 20, 26]); if (!im) return;
  UI.sprites[kind + 'still'] = im; UI.set(g, cam.Z);
  g.imageSmoothingEnabled = false; UI.knockedOut(kind, Math.round(cx - 10 * U), Math.round(feetY - 24 * U), 20 * U, 26 * U);
}

// ---------------------------------------------------------------- the home, perch, labels and sign (perchScene from film.js; call inside withHomeCam)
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
const ASK = 'Which launch date should the posts use: Friday or Monday?';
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
    if (b.out) drawKnockedOut(b.kind, cx, fy, U);
    else drawBird({ kind: b.kind, mood: b.mood ?? 'working', eggs: b.eggs ?? 0, helpers: b.helpers ?? 0, t: NOW / 1000 + (b.dt ?? i * 0.37), cx, feetY: fy, U });
  });
  UI.set(g, Z); UI.setBattery(o.battery ?? null);
  const look = UI.LOOK[o.home], ends = [-1e9, -1e9, -1e9];
  o.birds.forEach((b, i) => {
    if (b.hidden || b.at) return;
    if (!(b.you || o.hover === i || b.label)) return;
    const flag = b.label?.flag ?? '', text = b.label?.text ?? b.short, name = b.you ? 'You · ' + b.name : b.name;
    const w = UI.measure(name, text, look), left = slots[i] - w / 2;
    let level = ends.findIndex((e) => left > e + 8); if (level < 0) level = ends.indexOf(Math.min(...ends));
    const headTop = perchY - 34 * Z, top = headTop - 10 - level * 36 * Z;
    const pop = b.pop == null ? 1 : easeOut(clamp(b.pop));
    if (pop <= 0) return;
    g.save(); g.translate(0, Math.round((1 - pop) * 14 * Z)); g.globalAlpha = pop;
    UI.label(slots[i], top, headTop, name, text, look, 'placard', flag, b.c);
    g.restore(); ends[level] = left + w;
  });
  const s = o.sign ?? { roll: 0 }, roll = s.roll ?? 0;
  const sw = Math.min(330 * Z, perchL - 24 * Z), sxp = Math.round((x0 + x1) / 2 - sw / 2), syp = Math.round(perchY + 22 * Z / 1.5 + 6);
  const text = s.text ?? '', unitsW = sw / K, lines = wrap(g, unitsW - 30, text || 'x', false).length, unitsH = 46 + lines * 27 + 14, shH = unitsH * K;
  const rope = HOMES[o.home].rope, rollY = syp + roll * shH;
  if (roll > 0.01) {
    if (rope) { g.fillStyle = rope; g.fillRect(sxp + 14, perchY + 6, 3, syp - perchY - 6); g.fillRect(sxp + sw - 17, perchY + 6, 3, syp - perchY - 6); }
    g.save(); g.beginPath(); g.rect(sxp - 30, syp - 30, sw + 60, shH * roll + 30); g.clip();
    g.translate(sxp, syp); g.scale(K, K); HOMES[o.home].sign(g, 0, 0, unitsW, unitsH, s.name, text, s.c); g.restore();
  }
  if (o.perchLen > 60) {
    const rw = roll > 0.01 ? sw + 8 : 70 * Z, rx = roll > 0.01 ? sxp - 4 : Math.round((x0 + x1) / 2 - rw / 2), ry = roll > 0.01 ? rollY - 2 : perchY + 18;
    if (roll <= 0.01 && rope) { g.fillStyle = rope; g.fillRect(rx + 8, perchY + 6, 2, ry - perchY - 6); g.fillRect(rx + rw - 10, perchY + 6, 2, ry - perchY - 6); }
    g.fillStyle = '#2a2433'; g.fillRect(rx - 3, ry - 1, rw + 6, 10); g.fillStyle = look.edge === '#2a2433' ? look.trim : look.edge; g.fillRect(rx, ry + 1, rw, 6); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(rx, ry + 1, rw, 2);
    g.fillStyle = '#2a2433'; g.fillRect(rx - 7, ry - 3, 5, 14); g.fillRect(rx + rw + 2, ry - 3, 5, 14);
    if (roll <= 0.01) { g.fillStyle = look.trim; g.fillRect(rx + rw / 2 - 4, ry + 9, 8, 5); g.fillStyle = '#2a2433'; g.fillRect(rx + rw / 2 - 1, ry + 14, 2, 4); }
    if (s.who != null && roll > 0.5) { g.fillStyle = s.c; g.beginPath(); g.moveTo(slots[s.who] - 6, perchY + 10); g.lineTo(slots[s.who] + 6, perchY + 10); g.lineTo(slots[s.who], perchY + 4); g.fill(); }
  }
  return { slots, perchY, x0, x1, hx, hy, sign: { x: sxp, y: syp, w: sw, h: shH } };
}
const rollAt = (t, down, up = 1e9) => (t < down ? 0 : t < up ? 1 - Math.pow(0.86, 60 * (t - down)) : Math.pow(0.86, 60 * (t - up)) * (1 - Math.pow(0.86, 60 * (up - down))));
const flockBirds = (over = {}) => FLOCK.map((b, i) => ({ ...b, ...(over[i] ?? {}) }));

// the pointer (desktop coordinates)
function cursor(wx, wy, press = 0) {
  const x = sx(wx), y = sy(wy), s = cam.Z / 2.5 * 1.6;
  if (press > 0) { g.save(); g.strokeStyle = `rgba(255,255,255,${0.9 * (1 - press)})`; g.lineWidth = 4 * s; g.beginPath(); g.arc(x, y, (14 + 40 * press) * s, 0, 7); g.stroke(); g.restore(); }
  g.save(); g.translate(x, y); g.scale(s, s);
  g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 26); g.lineTo(6.5, 20); g.lineTo(11, 30); g.lineTo(15, 28.2); g.lineTo(10.6, 18.6); g.lineTo(19, 18.6); g.closePath();
  g.fillStyle = '#111'; g.strokeStyle = '#fff'; g.lineWidth = 2.2; g.lineJoin = 'round'; g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 4; g.shadowOffsetY = 1.5; g.stroke(); g.shadowColor = 'transparent'; g.fill(); g.restore();
}

// ---------------------------------------------------------------- the whole desktop for a state
// st: { f, editor: {...}, home: { perchLen, birds, working, needs, sign, hover, battery, homeX } | null, menu: {text, alert} | null,
//       cursor: { x, y, press } (desktop coords) | null, after: fn (extra drawing on top, desktop camera) }
function desktop(st) {
  NOW = st.f / 30 * 1000;
  wallpaper();
  editor(st.f, st.editor ?? {});
  if (st.window) st.window();
  if (st.home) withHomeCam(() => { HOME_X = st.home.homeX ?? SCR.w - 64; perchScene({ home: st.home.kind ?? 'honey', eggs: 1, ...st.home }); HOME_X = SCR.w - 64; });
  menuBar(st.f, st.menu ?? null);
  if (st.after) st.after();
  if (st.cursor) cursor(st.cursor.x, st.cursor.y, st.cursor.press ?? 0);
}
async function settle(drawFn) { for (let k = 0; k < 8; k++) { PENDING = []; drawFn(); if (!PENDING.length) break; await Promise.all(PENDING); } }
