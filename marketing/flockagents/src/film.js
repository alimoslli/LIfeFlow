// FlockAgents launch video (9:16, 1080x1920, 30 fps). Every bird, home, perch, label and sign is drawn by the app's own
// code (app-core.js / app-ui.js, extracted verbatim from the preview page). This file only places them on a drawn Mac
// desktop, moves the camera in whole pixel steps, and adds captions. Window, Murmuration and Flock Party shots are the
// brief's real screenshots, shown at whole-number scales with nearest-neighbour sampling.
'use strict';
const FPS = 30, W = 1080, H = 1920;
const cv = document.getElementById('c');
const g = cv.getContext('2d');
const UI = makeAppUI();
let NOW = 0; // ms: the clock the app's drawing code reads (sign cursors, scan lines)
performance.now = () => NOW;
// The product name is on hold: every on-screen use reads this one constant. Change it and re-render.
const NAME = '[NAME]';
const APPS = ['Claude Code', 'Codex', 'Cursor', 'Gemini CLI'];

// ---------------------------------------------------------------- timing (edit here to retime to the voice note)
// Shot lengths in seconds. Captions and cues are relative to each shot's start, so a shot can be stretched on its own.
const SHOTS = [
  ['hook', 3.0], ['meet', 5.0], ['home', 5.5], ['states', 7.0], ['labels', 5.0], ['needs', 8.0],
  ['eggs', 6.0], ['limit', 6.0], ['homes', 5.5], ['fun', 9.0], ['window', 6.5], ['end', 3.0],
];
// The voiceover, one line per shot, split into caption phrases [start, end, text] (seconds from the shot's start).
const VO = {
  hook: [[0, 3.0, '']],
  meet: [[0.1, 1.6, `Meet ${NAME}.`], [1.6, 4.9, "It shows what your agents are doing, and takes you to them."]],
  home: [[0.1, 3.6, 'Every Claude Code, Codex, Cursor or Gemini CLI chat gets a pixel bird,'], [3.6, 5.4, 'on the edge of your Mac.']],
  states: [[0.1, 1.5, "At its laptop, it's working."], [1.5, 2.7, 'Dots: thinking.'], [2.7, 4.0, 'Chicks are helpers.'], [4.0, 5.6, 'A hop and a note: done.'], [5.6, 6.9, 'Quiet chats nap.']],
  labels: [[0.1, 2.6, "Point at a bird to see what it's doing."], [2.6, 4.9, 'Yours says You.']],
  needs: [[0.1, 3.0, 'When a chat needs you, its bird flies over.'], [3.0, 6.2, 'Its label turns red, and the sign drops with the question.'], [6.2, 7.9, "Click, and you're there."]],
  eggs: [[0.1, 3.6, 'Every finished task becomes an egg, with one plain line of what happened.'], [3.6, 5.9, 'Your hundredth hatches the Phoenix.']],
  limit: [[0.1, 2.8, 'Near your usage limit, the sign warns you.'], [2.8, 5.9, 'Hit it, and a bird plays dead until it lifts.']],
  homes: [[0.1, 3.25, 'Seven homes: Honey, Rocket, Lighthouse, UFO,'], [3.25, 5.4, 'Balloon, Windmill, Treehouse.']],
  fun: [[0.1, 1.0, 'Waiting? Play.'], [1.0, 2.0, 'Option X sends your flock after your pointer.'], [2.0, 3.5, 'Double-click for a chirp.'], [3.5, 5.5, 'Stack birds. Toss eggs.'], [5.5, 8.9, 'And after a big task: Flock Party!']],
  window: [[0.1, 3.3, 'Click the house for your flock, games and settings.'], [3.3, 6.4, 'It never sees your code, files or messages.']],
  end: [[0.2, 2.9, `${NAME}. Coming soon.`]],
};
const START = {}; { let t = 0; for (const [id, d] of SHOTS) { START[id] = t; t += d; } START._end = t; }
const TOTAL = START._end;
const CUES = []; // sound cues collected while drawing: [time, kind, arg]
function cue(id, at, kind, arg) { CUES.push([+(START[id] + at).toFixed(3), kind, arg ?? null]); }

// ---------------------------------------------------------------- small helpers
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const easeOut = (k) => 1 - Math.pow(1 - k, 3);
const INKC = '#142033';

// ---------------------------------------------------------------- the desktop (drawn, generic)
const SCR = { w: 1512, h: 982 }; // a 14-inch Mac screen in points
const HOME_X = 1448, PERCH_Y = 410; // the home sits on the right edge; birds stand on this line
let cam = { Z: 2.5, px: 0, py: 0 };
const sx = (wx) => Math.round(wx * cam.Z) - cam.px;
const sy = (wy) => Math.round(wy * cam.Z) - cam.py;
// Put world point (wx, wy) at screen (fx, fy). Z is always a whole multiple of 2.5 (birds 2, 4, 6, 8 px per pixel).
function camera(Z, wx, wy, fx = W / 2, fy = H / 2, clampToScreen = true) {
  let px = Math.round(wx * Z - fx), py = Math.round(wy * Z - fy);
  if (clampToScreen) { px = clamp(px, 0, Math.round(SCR.w * Z) - W); py = clamp(py, 0, Math.round(SCR.h * Z) - H); }
  cam = { Z, px, py };
}
const BASE = () => camera(2.5, SCR.w, 0, W, 0); // the right edge of the screen, menu bar at the top

function wallpaper() {
  const gr = g.createLinearGradient(0, sy(0), 0, sy(SCR.h));
  gr.addColorStop(0, '#9dbfe6'); gr.addColorStop(0.45, '#c9daef'); gr.addColorStop(0.8, '#ecdcd4'); gr.addColorStop(1, '#f4d2bd');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // two very soft light pools, so the plain wallpaper has some depth
  for (const [wx, wy, r, a] of [[1240, 180, 420, 0.28], [880, 760, 520, 0.18]]) {
    const rg = g.createRadialGradient(sx(wx), sy(wy), 0, sx(wx), sy(wy), r * cam.Z);
    rg.addColorStop(0, `rgba(255,255,255,${a})`); rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg; g.fillRect(0, 0, W, H);
  }
}
function rrect(x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
// A plain, generic editor window with an agent chat running in it (grey lines, a chat box). No real app's look.
function chatWindow() {
  const Z = cam.Z, x = sx(560), y = sy(64), w = Math.round(640 * Z), h = Math.round(520 * Z);
  g.save(); g.shadowColor = 'rgba(30,40,70,.22)'; g.shadowBlur = 30 * Z / 2.5; g.shadowOffsetY = 8 * Z / 2.5;
  rrect(x, y, w, h, 12 * Z); g.fillStyle = '#fbfcfe'; g.fill(); g.restore();
  g.save(); rrect(x, y, w, h, 12 * Z); g.clip();
  g.fillStyle = '#eef1f6'; g.fillRect(x, y, w, 30 * Z); g.fillStyle = '#dfe4ec'; g.fillRect(x, y + 30 * Z, w, Z);
  for (let k = 0; k < 3; k++) { g.fillStyle = '#c9cfd9'; g.beginPath(); g.arc(x + (18 + k * 20) * Z, y + 15 * Z, 6 * Z, 0, 7); g.fill(); }
  const rows = [[60, 0.55, '#c8d0dc'], [84, 0.72, '#d6dce6'], [108, 0.4, '#d6dce6'], [146, 0.62, '#c8d0dc'], [170, 0.5, '#d6dce6'], [194, 0.68, '#d6dce6'], [218, 0.3, '#d6dce6'],
    [256, 0.58, '#c8d0dc'], [280, 0.44, '#d6dce6'], [304, 0.66, '#d6dce6'], [342, 0.36, '#c8d0dc'], [366, 0.6, '#d6dce6'], [390, 0.52, '#d6dce6']];
  for (const [ry, f, c] of rows) { g.fillStyle = c; rrect(x + 36 * Z, y + ry * Z, w * f * 0.86, 9 * Z, 4.5 * Z); g.fill(); }
  // the chat box
  g.fillStyle = '#ffffff'; g.strokeStyle = '#d3d9e2'; g.lineWidth = 1.5 * Z; rrect(x + 30 * Z, y + h - 86 * Z, w - 60 * Z, 56 * Z, 14 * Z); g.fill(); g.stroke();
  g.fillStyle = '#c3cad5'; rrect(x + 50 * Z, y + h - 63 * Z, 180 * Z, 9 * Z, 4.5 * Z); g.fill();
  g.restore();
}
function menuBar(status) {
  const Z = cam.Z, y = sy(0), h = Math.round(26 * Z);
  if (y + h < 0) return;
  g.fillStyle = 'rgba(246,248,252,.78)'; g.fillRect(0, y, W, h); g.fillStyle = 'rgba(20,30,50,.10)'; g.fillRect(0, y + h - 1, W, 1);
  g.fillStyle = '#1a2230'; g.font = `600 ${13 * Z}px Inter`; g.textBaseline = 'middle'; g.textAlign = 'right';
  const right = sx(SCR.w - 14); g.fillText('Wed 10:41', right, y + h / 2 + 1);
  // a generic battery glyph
  const bx = right - 116 * Z; g.strokeStyle = '#1a2230'; g.lineWidth = 1.2 * Z; rrect(bx, y + 8.5 * Z, 22 * Z, 10 * Z, 2.5 * Z); g.stroke(); g.fillStyle = '#1a2230'; g.fillRect(bx + 2 * Z, y + 10.5 * Z, 15 * Z, 6 * Z); g.fillRect(bx + 23 * Z, y + 11.5 * Z, 1.6 * Z, 4 * Z);
  // FlockAgents in the menu bar: a little bird and how many chats are working, or who needs you
  if (status) {
    const tx = bx - 14 * Z; g.fillStyle = status.alert ? '#d9412f' : '#1a2230'; g.fillText(status.text, tx, y + h / 2 + 1);
    const tw = g.measureText(status.text).width, U = Math.max(2, Math.round(Z * 0.8 / 2) * 2);
    drawBird({ kind: status.kind ?? 'chicken', mood: status.alert ? 'needs' : 'still', t: NOW / 1000, cx: tx - tw - 9 * Z, feetY: y + h - 4 * Z, U: U / 2 });
  }
  g.textAlign = 'left';
}

// ---------------------------------------------------------------- birds: the app's birdSvg, frozen at time t
const IMGS = new Map(); let PENDING = [];
function svgImage(svg) {
  let im = IMGS.get(svg);
  if (!im) { im = new Image(); im._p = new Promise((r) => { im.onload = r; im.onerror = r; }); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); IMGS.set(svg, im); }
  if (!im.complete || !im.naturalWidth) { PENDING.push(im._p); return null; }
  return im;
}
const parser = new DOMParser(), ser = new XMLSerializer();
// The sprites animate with discrete SMIL steps; sample them at t so each frame is exact and repeatable.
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
// U = screen pixels per sprite unit (always even, so every half-unit sprite pixel is a whole number of pixels).
function birdImage(kind, mood, eggs, helpers, t, U, vb = [0, -4, 68, 34]) {
  const svg = PerchBirds.birdSvg(kind, mood, eggs, helpers, true).replace('viewBox="0 0 68 30"', `viewBox="${vb.join(' ')}" width="${vb[2] * U}" height="${vb[3] * U}"`);
  return svgImage(freeze(svg, t));
}
function drawBird({ kind, mood = 'working', eggs = 0, helpers = 0, t = 0, cx, feetY, U, alpha = 1 }) {
  const im = birdImage(kind, mood, eggs, helpers, t, U); if (!im) return;
  g.save(); g.globalAlpha = alpha; g.imageSmoothingEnabled = false;
  g.drawImage(im, Math.round(cx - 13 * U), Math.round(feetY - 32 * U)); g.restore();
}
function drawKnockedOut(kind, t, cx, feetY, U) {
  const im = birdImage(kind, 'still', 0, 0, 0, U, [3, 4, 20, 26]); if (!im) return;
  UI.sprites[kind + 'still'] = im; UI.set(g, cam.Z);
  g.imageSmoothingEnabled = false; UI.knockedOut(kind, Math.round(cx - 10 * U), Math.round(feetY - 24 * U), 20 * U, 26 * U);
}

// ---------------------------------------------------------------- the home, its perch, labels and sign (from the preview page's frame())
const FLOCK = UI.flock; // COO (turkey), This chat (chicken), Main (cardinal), Marketing (penguin)
const ASK = 'Can I delete the old test files, or do you want to keep them?';
const slotX = (perchLen, n, i) => HOME_X - perchLen + 30 + i * (perchLen - 50) / (n - 1 + 0.3);
function pxAt(hx, hy, P) {
  return (x, y, c, w = 1, h = 1) => {
    const X0 = Math.round(hx + x * P), Y0 = Math.round(hy + y * P);
    let X1 = Math.round(hx + (x + w) * P), Y1 = Math.round(hy + (y + h) * P);
    if (X1 <= X0) X1 = X0 + 1; if (Y1 <= Y0) Y1 = Y0 + 1;
    g.fillStyle = c; g.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
  };
}
// o: { home, perchLen, working, needs, birds: [{ kind, name, short, c, mood, eggs, helpers, you, hidden, at:{x,y} (world), label:{flag,text}, out }],
//      hover, sign: { roll, who, name, c, text }, battery, eggs }
function perchScene(o) {
  const Z = cam.Z, T = PERCHES[o.home], P = 2 * Z, K = 0.625 * Z, U = Math.round(1.6 * Z);
  const hx = sx(HOME_X), perchY = sy(PERCH_Y), hy = perchY - T.y * P;
  const perchL = Math.round(o.perchLen * Z), x1 = hx + T.x * P, x0 = x1 - perchL - T.x * P;
  const st = { working: o.working, needs: !!o.needs };
  g.save(); g.translate(x1, perchY); g.scale(K, K); T.beam(g, -(x1 - x0) / K, 0, 0, NOW, st); g.restore();
  g.imageSmoothingEnabled = false;
  HOMES[o.home].draw(pxAt(hx, hy, P), { t: NOW, working: o.working, needs: !!o.needs, eggs: o.eggs ?? 1 });
  const n = o.birds.length, slots = o.birds.map((_, i) => sx(slotX(o.perchLen, n, i)));
  const feet = perchY - 3 * Z;
  o.birds.forEach((b, i) => {
    if (b.hidden) return;
    const cx = b.at ? sx(b.at.x) : slots[i], fy = b.at ? sy(b.at.y) : feet;
    if (b.out) drawKnockedOut(b.kind, NOW / 1000, cx, fy, U);
    else drawBird({ kind: b.kind, mood: b.mood ?? 'working', eggs: b.eggs ?? 0, helpers: b.helpers ?? 0, t: NOW / 1000 + (b.dt ?? i * 0.37), cx, feetY: fy, U });
  });
  // Labels: your chat's bird, the bird you point at, and a bird that needs you.
  UI.set(g, Z); UI.setBattery(o.battery ?? null);
  const look = UI.LOOK[o.home], ends = [-1e9, -1e9, -1e9];
  o.birds.forEach((b, i) => {
    if (b.hidden || b.at) return;
    if (!(b.you || o.hover === i || b.label)) return;
    const flag = b.label?.flag ?? '', text = b.label?.text ?? b.short;
    const w = UI.measure(b.you ? 'You · ' + b.name : b.name, text, look), left = slots[i] - w / 2;
    let level = ends.findIndex((e) => left > e + 8); if (level < 0) level = ends.indexOf(Math.min(...ends));
    const headTop = perchY - 34 * Z, top = headTop - 10 - level * 36 * Z;
    const pop = b.pop == null ? 1 : easeOut(clamp(b.pop)); // a label pops up on its stick
    g.save(); g.translate(0, Math.round((1 - pop) * 14 * Z)); g.globalAlpha = pop;
    UI.label(slots[i], top, headTop, b.you ? 'You · ' + b.name : b.name, text, look, 'placard', flag, b.c);
    g.restore(); ends[level] = left + w;
  });
  // The sign: rolled up as a little scroll, or down with what a bird is asking / the usage warning.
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
const flockBirds = (over = {}) => FLOCK.map((b, i) => ({ ...b, you: i === 1, ...(over[i] ?? {}) }));

// ---------------------------------------------------------------- pointer, captions, chips, titles
function cursor(wx, wy, press = 0) {
  const x = sx(wx), y = sy(wy), s = cam.Z / 2.5 * 1.6;
  if (press > 0) { g.save(); g.strokeStyle = `rgba(255,255,255,${0.9 * (1 - press)})`; g.lineWidth = 4; g.beginPath(); g.arc(x, y, 14 + 40 * press, 0, 7); g.stroke(); g.restore(); }
  g.save(); g.translate(x, y); g.scale(s, s);
  g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 26); g.lineTo(6.5, 20); g.lineTo(11, 30); g.lineTo(15, 28.2); g.lineTo(10.6, 18.6); g.lineTo(19, 18.6); g.closePath();
  g.fillStyle = '#111'; g.strokeStyle = '#fff'; g.lineWidth = 2.2; g.lineJoin = 'round'; g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 4; g.shadowOffsetY = 1.5; g.stroke(); g.shadowColor = 'transparent'; g.fill(); g.restore();
}
function lines(text, maxW, font) {
  g.font = font; const out = []; let line = '';
  for (const word of text.split(' ')) { const next = line ? line + ' ' + word : word; if (g.measureText(next).width > maxW && line) { out.push(line); line = word; } else line = next; }
  out.push(line); return out;
}
function caption(text, a = 1) {
  if (!text) return;
  const font = '700 50px Inter', ls = lines(text, 880, font), lh = 64, h = ls.length * lh + 44, y = 1580 - h;
  const wmax = Math.max(...ls.map((l) => g.measureText(l).width)) + 64;
  g.save(); g.globalAlpha = a; g.fillStyle = 'rgba(14,18,28,.80)'; rrect(W / 2 - wmax / 2, y, wmax, h, 30); g.fill();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'top'; g.font = font;
  ls.forEach((l, k) => g.fillText(l, W / 2, y + 24 + k * lh)); g.restore();
}
function chip(text, x, y, a = 1, o = {}) {
  g.save(); g.globalAlpha = a; g.font = `700 ${o.size ?? 36}px Inter`; const w = g.measureText(text).width + 48, h = (o.size ?? 36) + 30;
  const left = o.align === 'left' ? x : o.align === 'right' ? x - w : x - w / 2;
  g.shadowColor = 'rgba(20,30,50,.18)'; g.shadowBlur = 18; g.shadowOffsetY = 4;
  g.fillStyle = o.bg ?? '#ffc43d'; rrect(left, y, w, h, h / 2); g.fill(); g.shadowColor = 'transparent';
  g.fillStyle = o.fg ?? INKC; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(text, left + 24, y + h / 2 + 1); g.restore();
  return w;
}
function title(text, y, o = {}) {
  g.save(); g.globalAlpha = o.a ?? 1; g.font = `700 ${o.size ?? 92}px "Space Grotesk"`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const ls = lines(text, o.maxW ?? 960, g.font), lh = (o.size ?? 92) * 1.08;
  if (o.dark) { g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 24; } else { g.shadowColor = 'rgba(255,255,255,.55)'; g.shadowBlur = 20; }
  g.fillStyle = o.color ?? (o.dark ? '#ffffff' : INKC);
  ls.forEach((l, k) => g.fillText(l, W / 2, y + k * lh)); g.restore();
}
function keycap(label, x, y, size = 92) {
  g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 14; g.shadowOffsetY = 6;
  g.fillStyle = '#f7f8fb'; rrect(x, y, size, size, 18); g.fill(); g.shadowColor = 'transparent';
  g.fillStyle = '#dfe3ea'; rrect(x, y + size - 12, size, 12, 6); g.fill();
  g.fillStyle = '#1a2230'; g.font = `700 ${size * 0.46}px Inter`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, x + size / 2, y + size / 2 - 4); g.restore();
}

// ---------------------------------------------------------------- screenshots (the brief's real pictures)
const PIC = {};
const PIC_FILES = { murm: 'img15.jpg', party: 'img11.jpg', partyIn: 'img13.jpg', partyMid: 'img14.jpg', dj: 'img12.jpg', flock: 'img16.jpg', play: 'img17.jpg', settings: 'img18.jpg', dark: 'img19.jpg' };
async function loadPics() {
  await Promise.all(Object.entries(PIC_FILES).map(([k, f]) => new Promise((r) => { const im = new Image(); im.onload = () => { PIC[k] = im; r(); }; im.src = '../brief/' + f; })));
  for (const im of Object.values(PIC)) { // the average colour of the top and bottom rows, to extend each picture to the full frame
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const avg = (y) => { const d = x.getImageData(0, y, im.width, 1).data; let r = 0, gg = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; } const n = d.length / 4; return `rgb(${r / n | 0},${gg / n | 0},${b / n | 0})`; };
    im._avg = avg;
  }
}
// Draw part of a picture at a whole-number scale, nearest neighbour, at integer pixels; extend its top/bottom colours to fill the frame.
function picture(im, [px, py, pw, ph], scale, dx, dy, o = {}) {
  dx = Math.round(dx); dy = Math.round(dy);
  if (o.fill) {
    const top = im._avg(py), bot = im._avg(py + ph - 1);
    g.fillStyle = top; g.fillRect(0, 0, W, dy + 2); g.fillStyle = bot; g.fillRect(0, dy + ph * scale - 2, W, H);
    g.fillStyle = top; g.fillRect(0, 0, dx + 1, H); g.fillRect(dx + pw * scale - 1, 0, W, H);
  }
  g.imageSmoothingEnabled = false; g.drawImage(im, px, py, pw, ph, dx, dy, pw * scale, ph * scale);
  if (o.fill) { // feather the seams
    const f = 36; for (const [y0, c, dir] of [[dy, im._avg(py), 1], [dy + ph * scale, im._avg(py + ph - 1), -1]]) {
      const gr = g.createLinearGradient(0, y0, 0, y0 + dir * f); gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)'.replace('0,0,0', c.slice(4, -1)));
      g.fillStyle = gr; g.fillRect(dx, Math.min(y0, y0 + dir * f), pw * scale, f);
    }
  }
}
function appWindow(im, dx, dy, o = {}) {
  dx = Math.round(dx); dy = Math.round(dy);
  g.save(); g.shadowColor = 'rgba(20,30,60,.32)'; g.shadowBlur = 50; g.shadowOffsetY = 18; rrect(dx, dy, im.width, im.height, 22); g.fillStyle = '#fff'; g.fill(); g.restore();
  g.save(); rrect(dx, dy, im.width, im.height, 22); g.clip(); g.imageSmoothingEnabled = false;
  if (o.clipX != null) { g.beginPath(); g.rect(dx, dy, o.clipX, im.height); g.clip(); }
  g.drawImage(im, dx, dy);
  for (const [cx, cy, cw, ch, cc] of o.cover ?? []) { g.fillStyle = cc; g.fillRect(dx + cx, dy + cy, cw, ch); } // hide text that names the product (name on hold)
  g.restore();
  g.save(); rrect(dx + 0.5, dy + 0.5, im.width - 1, im.height - 1, 22); g.strokeStyle = 'rgba(20,30,50,.12)'; g.lineWidth = 1; g.stroke(); g.restore();
}
// A strip of the real window at 2x (nearest neighbour) on a rounded white card, sliding up.
function card(im, src, scale, x, y, a = 1) {
  const w = src[2] * scale, h = src[3] * scale; y = Math.round(y + (1 - a) * 40);
  g.save(); g.globalAlpha = a; g.shadowColor = 'rgba(20,30,60,.25)'; g.shadowBlur = 40; g.shadowOffsetY = 12; rrect(x, y, w, h, 28); g.fillStyle = '#fff'; g.fill(); g.restore();
  g.save(); g.globalAlpha = a; rrect(x, y, w, h, 28); g.clip(); g.imageSmoothingEnabled = false; g.drawImage(im, ...src, x, y, w, h); g.restore();
}
// A real window screenshot at 2x (nearest neighbour) filling the frame below the title, panned between two of its points.
const VT = 470;
function bigShot(im, k, from, to, o = {}) {
  const s = 2, cx = lerp(from[0], to[0], k), cy = lerp(from[1], to[1], k);
  const dx = Math.round(clamp(W / 2 - cx * s, W - im.width * s - 24, 24)), dy = Math.round(clamp(1080 - cy * s, H - im.height * s - 420, VT + 30));
  g.save(); g.beginPath(); g.rect(0, VT, o.clipX ?? W, H - VT); g.clip();
  if (!o.noShadow) { g.save(); g.shadowColor = 'rgba(20,30,60,.35)'; g.shadowBlur = 60; g.shadowOffsetY = 20; rrect(dx, dy, im.width * s, im.height * s, 40); g.fillStyle = '#fff'; g.fill(); g.restore(); }
  rrect(dx, dy, im.width * s, im.height * s, 40); g.clip(); g.imageSmoothingEnabled = false;
  g.drawImage(im, dx, dy, im.width * s, im.height * s);
  for (const [x, y, w, h, c] of o.cover ?? []) { g.fillStyle = c; g.fillRect(dx + x * s, dy + y * s, w * s, h * s); } // hide text that names the product (name on hold)
  g.restore();
  return (x, y) => [dx + x * s, dy + y * s];
}
function ringAt(at, x, y, w, h, a, t) { const [X, Y] = at(x - 6, y - 6); ring(X, Y, (w + 12) * 2, (h + 12) * 2, a, t); }
function ring(x, y, w, h, a = 1, t = 0) {
  g.save(); g.globalAlpha = a; g.strokeStyle = '#ffb627'; g.lineWidth = 6 + Math.sin(t * 8) * 1.2; g.shadowColor = 'rgba(255,182,39,.6)'; g.shadowBlur = 18;
  rrect(Math.round(x), Math.round(y), Math.round(w), Math.round(h), 16); g.stroke(); g.restore();
}

// ---------------------------------------------------------------- the shots. Each draws frame-local time t (seconds).
const SHOT = {};

// The flock at 2x: a shorter perch (users drag its tip to set its length) so perch, birds and home fill the frame.
const LEN = 180;
const WIDE = (k = 0.5, fy = 960) => camera(5, lerp(1372, 1404, clamp(k)), PERCH_Y, W / 2, fy);
// Birds flying in from the sky to their spots on the perch, one after another.
function flyIn(birds, t, t0, len, gap = 0.2, from = { x: 1250, y: 230 }) {
  const n = birds.length;
  birds.forEach((b, i) => {
    const k = seg(t, t0 + i * gap, t0 + i * gap + 0.9);
    if (k <= 0) { b.hidden = true; return; }
    if (k < 1) { const e = ease(k); b.at = { x: lerp(from.x - i * 12, slotX(len, n, i), e), y: lerp(from.y - (i % 2) * 30, PERCH_Y - 3, e) - Math.sin(e * Math.PI) * 26 }; b.mood = 'onit'; }
  });
  return birds;
}

// 1. Hook: a bird has already left the perch and is flying to you. The line is readable on the very first frame.
SHOT.hook = (t) => {
  WIDE(0.5 + 0.3 * ease(seg(t, 0, 3))); wallpaper();
  const n = 4, from = { x: slotX(LEN, n, 3), y: PERCH_Y - 4 }, to = { x: 1326, y: 348 };
  const k = easeOut(seg(t, -0.9, 1.4)), bob = Math.sin(t * 9) * 2;
  const at = { x: lerp(from.x, to.x, k) + (k >= 1 ? Math.sin(t * 2.4) * 4 : 0), y: lerp(from.y, to.y, k) - Math.sin(k * Math.PI) * 26 + bob };
  perchScene({ home: 'ufo', perchLen: LEN, working: true, needs: true, birds: flockBirds({ 3: { mood: 'needs', at } }) });
  title('Your AI agent needs you.', 150, { size: 88 });
  title("And you're on your phone.", 340, { size: 52, color: '#2b3a52', a: seg(t, 0.9, 1.2) });
  if (t === 0) { cue('hook', 0, 'flap', 'penguin'); cue('hook', 0.25, 'chirp', 'penguin'); cue('hook', 1.3, 'chirp', 'penguin'); cue('hook', 2.1, 'flap', 'penguin'); }
};

// 2. Meet: punch in (whole step, 2x to 3x) on the flock at work, then a slow drift along the perch.
SHOT.meet = (t) => {
  const n = 4;
  if (t < 0.1) WIDE(0.8); else camera(7.5, lerp(slotX(LEN, n, 1.0), slotX(LEN, n, 2.2), ease(seg(t, 0.2, 4.9))), PERCH_Y, W / 2, 1000);
  wallpaper();
  const back = seg(t, 0, 0.6); // the bird that flew over is back, on it
  perchScene({ home: 'ufo', perchLen: LEN, working: true, birds: flockBirds({ 3: { mood: back < 1 ? 'onit' : 'working' } }) });
  const a = easeOut(seg(t, 0.15, 0.55));
  g.save(); g.translate(0, (1 - a) * 30); title(NAME, 300, { size: 132, a }); g.restore();
  chip(APPS[0], 330, 1130, seg(t, 1.8, 2.1)); chip(APPS[1], 620, 1130, seg(t, 1.95, 2.25)); chip(APPS[2], 820, 1130, seg(t, 2.1, 2.4)); chip(APPS[3], W / 2, 1230, seg(t, 2.25, 2.55));
  if (t === 0) { cue('meet', 0.1, 'whoosh'); cue('meet', 0.2, 'chirp', 'penguin'); cue('meet', 0.6, 'typing', 3.8); cue('meet', 1.9, 'tick'); cue('meet', 2.05, 'tick'); cue('meet', 2.2, 'tick'); }
};

// 3. The home on the edge: quiet stub, chats start, the perch slides out, birds fly in; drag the perch tip.
SHOT.home = (t) => {
  WIDE(1 - ease(seg(t, 0.4, 4.6)));
  wallpaper();
  const out = ease(seg(t, 0.5, 1.3)), drag = ease(seg(t, 3.3, 4.3));
  const len = lerp(26, LEN, out) + drag * 30;
  const n = 4, working = t > 0.45;
  const birds = flockBirds().map((b) => ({ ...b, you: false }));
  birds.forEach((b, i) => {
    const t0 = 1.0 + i * 0.22, k = seg(t, t0, t0 + 0.9);
    if (k <= 0) { b.hidden = true; return; }
    if (k < 1) { const e = ease(k), sxw = HOME_X + 20, syw = PERCH_Y - 70; b.at = { x: lerp(sxw, slotX(len, n, i), e), y: lerp(syw, PERCH_Y - 3, e) - Math.sin(e * Math.PI) * 30 }; b.mood = 'onit'; }
    else b.mood = 'working';
  });
  perchScene({ home: 'ufo', perchLen: len, working, birds });
  const tip = HOME_X - len - 4;
  if (t > 2.6) cursor(lerp(1330, tip, ease(seg(t, 2.6, 3.2))), PERCH_Y + 6, t > 3.2 && t < 3.4 ? seg(t, 3.2, 3.4) : 0);
  chip('Right or left edge', W / 2, 330, seg(t, 2.2, 2.5)); chip('Drag it anywhere', W / 2, 430, seg(t, 2.5, 2.8)); chip('Stretch the perch', W / 2, 530, seg(t, 3.3, 3.6));
  if (t === 0) { for (let i = 0; i < 4; i++) { cue('home', 1.0 + i * 0.22, 'flap', FLOCK[i].kind); cue('home', 1.85 + i * 0.22, 'chirp', FLOCK[i].kind); } cue('home', 0.5, 'slide'); cue('home', 3.25, 'click'); cue('home', 3.4, 'slide'); }
};

// 4. What each bird shows: push in and glide along the perch.
const STATE_BIRDS = [
  { kind: 'turkey', mood: 'working', tag: 'Working' }, { kind: 'chicken', mood: 'thinking', tag: 'Thinking' }, { kind: 'cardinal', mood: 'working', helpers: 2, tag: 'Helpers' },
  { kind: 'penguin', mood: 'done', tag: 'Done' }, { kind: 'owl', mood: 'asleep', tag: 'Napping' },
];
SHOT.states = (t) => {
  const n = 5, beats = [0, 1.5, 2.7, 4.0, 5.6], len = 320;
  let i = 0; for (let k = 0; k < n; k++) if (t >= beats[k] - 0.2) i = k;
  const prev = Math.max(0, i - 1), k = ease(seg(t, beats[i] - 0.2, beats[i] + 0.25));
  const focus = (j) => slotX(len, n, j) + (j === 2 ? 50 : j === 3 ? 6 : 0);
  camera(5, lerp(focus(prev), focus(i), i === 0 ? 1 : k), PERCH_Y - 20, W / 2, 1060);
  wallpaper();
  const birds = STATE_BIRDS.map((b, j) => ({ ...b, name: b.tag, short: '', dt: j === 3 ? t - 4.0 : undefined }));
  const geo = perchScene({ home: 'ufo', perchLen: len, working: true, birds });
  STATE_BIRDS.forEach((b, j) => { const a = j === i ? seg(t, beats[j] - 0.1, beats[j] + 0.15) : 0.0; if (a > 0) chip(b.tag, geo.slots[j] + (j === 2 ? 110 : 0), geo.perchY + 150, a, { size: 44 }); });
  if (t === 0) { cue('states', 0, 'whoosh'); cue('states', 0.1, 'typing', 1.4); cue('states', 1.6, 'think'); cue('states', 2.8, 'chick'); cue('states', 3.1, 'chick'); cue('states', 4.05, 'chirp', 'penguin'); cue('states', 4.1, 'note'); cue('states', 5.7, 'snore'); }
};

// 5. Labels: point at a bird and it holds up its label. Yours is always up, marked You.
SHOT.labels = (t) => {
  const len = 300, n = 4;
  camera(5, lerp(slotX(len, n, 0.55), slotX(len, n, 1.55), ease(seg(t, 1.6, 2.6))), PERCH_Y - 40, W / 2, 1150);
  wallpaper();
  const p0 = { x: slotX(len, n, 0) + 6, y: PERCH_Y - 22 }, p2 = { x: slotX(len, n, 2) + 6, y: PERCH_Y - 22 }, start = { x: slotX(len, n, 0) - 60, y: PERCH_Y + 60 };
  const c = t < 1.7 ? { x: lerp(start.x, p0.x, ease(seg(t, 0.2, 0.8))), y: lerp(start.y, p0.y, ease(seg(t, 0.2, 0.8))) } : { x: lerp(p0.x, p2.x, ease(seg(t, 1.7, 2.6))), y: p0.y };
  const hover = t > 0.8 && t < 1.8 ? 0 : t > 2.6 ? 2 : -1;
  const birds = flockBirds({ 0: { pop: seg(t, 0.8, 1.0) }, 2: { pop: seg(t, 2.6, 2.8) }, 1: { pop: 1 } });
  perchScene({ home: 'honey', perchLen: len, working: true, birds, hover });
  cursor(c.x, c.y, t > 3.9 && t < 4.3 ? seg(t, 3.9, 4.3) : 0);
  chip('Click a bird to open its chat', W / 2, 330, seg(t, 3.7, 4.0));
  if (t === 0) { cue('labels', 0.8, 'pop'); cue('labels', 2.6, 'pop'); cue('labels', 3.9, 'click'); cue('labels', 0.82, 'chirp', 'turkey'); cue('labels', 2.62, 'chirp', 'cardinal'); }
};

// 6. A chat needs you: the bird flies over, waving (push in on it); its label turns red; the sign drops; click.
SHOT.needs = (t) => {
  const n = 4, home = { x: slotX(LEN, n, 3), y: PERCH_Y - 3 }, mid = { x: 1322, y: 318 };
  if (t >= 1.55 && t < 2.75) camera(7.5, mid.x - 4, mid.y - 30, W / 2, 900, false); else WIDE(0.35 + 0.6 * ease(seg(t, 0, 8)), 800);
  wallpaper();
  let at = null, mood = 'working';
  if (t > 0.3 && t < 1.6) { const e = ease(seg(t, 0.3, 1.6)); at = { x: lerp(home.x, mid.x, e), y: lerp(home.y, mid.y, e) - Math.sin(e * Math.PI) * 30 }; mood = 'needs'; }
  else if (t >= 1.6 && t < 2.7) { at = { x: mid.x + Math.sin((t - 1.6) * 3) * 4, y: mid.y + Math.sin((t - 1.6) * 6) * 3 }; mood = 'needs'; }
  else if (t >= 2.7 && t < 3.4) { const e = ease(seg(t, 2.7, 3.4)); at = { x: lerp(mid.x, home.x, e), y: lerp(mid.y, home.y, e) - Math.sin(e * Math.PI) * 24 }; mood = 'needs'; }
  else if (t >= 3.4 && t < 6.6) mood = 'alert';
  else if (t >= 6.6 && t < 7.3) mood = 'onit';
  const red = t >= 3.4 && t < 6.6;
  const push = t >= 1.55 && t < 2.75;
  const birds = flockBirds({ 1: { you: !push }, 3: { mood, at, label: red ? { flag: 'needs', text: 'Needs you' } : null, pop: seg(t, 3.4, 3.6) } });
  const roll = rollAt(t, 3.5, 6.6);
  const geo = perchScene({ home: 'treehouse', perchLen: LEN, working: true, needs: t > 0.3 && t < 6.6, birds, sign: { roll, who: 3, name: 'Marketing', c: FLOCK[3].c, text: ASK } });
  const signW = { x: (geo.sign.x + geo.sign.w * 0.55 + cam.px) / cam.Z, y: (geo.sign.y + geo.sign.h * 0.55 + cam.py) / cam.Z };
  if (t > 5.0) cursor(lerp(signW.x - 40, signW.x, ease(seg(t, 5.0, 6.0))), lerp(signW.y + 60, signW.y, ease(seg(t, 5.0, 6.0))), t > 6.2 && t < 6.6 ? seg(t, 6.2, 6.6) : 0);
  if (t > 6.6) chip('Opens that chat', W / 2, 190, seg(t, 6.6, 6.9));
  if (t === 0) { cue('needs', 0.3, 'flap', 'penguin'); cue('needs', 0.6, 'chirp', 'penguin'); cue('needs', 1.55, 'whoosh'); cue('needs', 1.7, 'chirp', 'penguin'); cue('needs', 2.3, 'chirp', 'penguin'); cue('needs', 2.7, 'flap', 'penguin'); cue('needs', 3.4, 'pop'); cue('needs', 3.5, 'roll'); cue('needs', 6.2, 'click'); cue('needs', 6.6, 'rollup'); cue('needs', 6.7, 'chirp', 'penguin'); }
};

// 7. Eggs: a finished task becomes an egg; the plain one-line result; task 100 hatches the Phoenix.
SHOT.eggs = (t) => {
  if (t < 2.3) {
    const len = LEN, n = 4; camera(7.5, slotX(len, n, 2) + 22 + 6 * t, PERCH_Y - 14, W / 2, 1060);
    wallpaper();
    perchScene({ home: 'honey', perchLen: len, working: true, birds: flockBirds({ 1: { you: false }, 2: { mood: 'egg', eggs: 3, dt: t } }) });
    chip('Every finished task is an egg', W / 2, 330, seg(t, 0.2, 0.5));
  } else if (t < 3.8) {
    BASE(); wallpaper();
    const at = bigShot(PIC.flock, ease(seg(t, 2.3, 3.8)), [250, 120], [250, 566]);
    ringAt(at, 250, 58, 92, 22, seg(t, 2.4, 2.6) * (t < 3.0 ? 1 : 0), t); ringAt(at, 70, 552, 362, 28, seg(t, 3.0, 3.2), t);
    title('My flock', 300, { size: 84 }); chip(t < 3.0 ? '6 done today' : 'One plain line of what happened', W / 2, 360, 1);
  } else {
    camera(12.5, HOME_X - 170, PERCH_Y - 18, W / 2, 1100, false); wallpaper();
    const glow = g.createRadialGradient(W / 2, 980, 0, W / 2, 980, 520); glow.addColorStop(0, 'rgba(255,214,110,.55)'); glow.addColorStop(1, 'rgba(255,214,110,0)'); g.fillStyle = glow; g.fillRect(0, 0, W, H);
    const k = easeOut(seg(t, 3.8, 4.25));
    drawBird({ kind: 'phoenix', mood: 'stretch', t: t - 3.8, cx: W / 2, feetY: 1180 + Math.round((1 - k) * 60 / 20) * 20, U: 20, alpha: k });
    title('The Phoenix', 330, { size: 104, a: seg(t, 4.1, 4.4) });
    chip('Hatches from your 100th finished task', W / 2, 400, seg(t, 4.3, 4.6));
  }
  if (t === 0) { cue('eggs', 0.0, 'whoosh'); cue('eggs', 0.15, 'chirp', 'cardinal'); for (const e of [0.0, 1.8]) cue('eggs', e + 0.3, 'egg'); cue('eggs', 2.3, 'whoosh'); cue('eggs', 3.8, 'sparkle'); cue('eggs', 4.0, 'chirp', 'phoenix'); }
};

// 8. The usage limit: the 85% warning; then a bird plays dead until the limit lifts.
SHOT.limit = (t) => {
  if (t < 2.8) {
    WIDE(0.4 + 0.5 * ease(seg(t, 0, 2.8)), 800); wallpaper();
    perchScene({ home: 'rocket', perchLen: LEN, working: true, birds: flockBirds(), battery: 85,
      sign: { roll: rollAt(t, 0.15), name: 'Usage', c: '#6b4f35', text: "You've used 85% of your 5-hour limit. It resets at 5:00 PM." } });
    chip('Warns you at 80% and 95%', W / 2, 190, seg(t, 0.4, 0.7));
  } else {
    const n = 4; WIDE(0.6 + 0.3 * ease(seg(t, 2.8, 6)), 800); wallpaper();
    const back = t > 5.2, hov = t > 4.2 && !back;
    const birds = flockBirds({ 2: back ? { mood: t < 5.6 ? 'onit' : 'working' } : { out: true, label: hov ? { flag: 'out', text: 'Back at 5:00 PM' } : null, pop: seg(t, 4.2, 4.4) } });
    perchScene({ home: 'lighthouse', perchLen: LEN, working: true, birds, battery: back ? null : 100,
      sign: { roll: rollAt(t, 2.8, 5.2), name: 'Usage', c: '#6b4f35', text: "You've hit your 5-hour limit. Your birds are out of juice until 5:00 PM." } });
    if (t > 4.0 && !back) cursor(lerp(slotX(LEN, n, 2) - 30, slotX(LEN, n, 2) + 6, ease(seg(t, 3.9, 4.2))), lerp(PERCH_Y + 30, PERCH_Y - 12, ease(seg(t, 3.9, 4.2))));
    chip('Plays dead until the limit lifts', W / 2, 190, seg(t, 3.0, 3.3));
  }
  if (t === 0) { cue('limit', 0.15, 'roll'); cue('limit', 2.8, 'bonk'); cue('limit', 2.85, 'roll'); cue('limit', 4.2, 'pop'); cue('limit', 5.2, 'boing'); cue('limit', 5.25, 'chirp', 'cardinal'); }
};

// 9. Seven homes: match cuts on the beat, same perch line, same birds.
const HOME_ORDER = ['honey', 'rocket', 'lighthouse', 'ufo', 'balloon', 'windmill', 'treehouse'];
SHOT.homes = (t) => {
  const i = clamp(Math.floor((t - 0.25) / 0.75), 0, 6), home = HOME_ORDER[i];
  camera(7.5, SCR.w, PERCH_Y, W, 1080);
  wallpaper();
  perchScene({ home, perchLen: 300, working: true, birds: flockBirds({ 1: { you: false } }) });
  title(HOMES[home].name, 360, { size: 120 });
  g.save(); g.font = '700 34px Inter'; g.fillStyle = '#2b3a52'; g.textAlign = 'center'; g.fillText(`${i + 1} of 7`, W / 2, 430); g.restore();
  if (t === 0) for (let k = 0; k < 7; k++) cue('homes', 0.25 + k * 0.75, 'swap', k);
};

// 10. Fun while you wait: Murmuration, Bird Choir, Bird Stack, Egg Toss, then the Flock Party.
SHOT.fun = (t) => {
  if (t < 2.0) {
    const im = PIC.murm; picture(im, [0, 92, 1000, 501], 1, 40, 700, { fill: true });
    keycap('⌥', 380, 380); keycap('X', 500, 380); title('Murmuration', 600, { size: 80, dark: true, a: seg(t, 0.1, 0.4) });
  } else if (t < 3.5) {
    const len = 300, n = 4; camera(5, slotX(len, n, 1.5), PERCH_Y - 40, W / 2, 1150); wallpaper();
    const sing = t > 2.45 && t < 3.45;
    perchScene({ home: 'honey', perchLen: len, working: true, birds: flockBirds({ 1: { mood: sing ? 'done' : 'working', dt: t - 2.45 }, 2: { you: false } }) });
    cursor(slotX(len, n, 1) + 10, PERCH_Y - 16, t > 2.2 && t < 2.5 ? seg(t, 2.2, 2.45) : 0);
    title('Bird Choir', 360, { size: 96, a: seg(t, 2.0, 2.2) }); chip('Double-click a bird', W / 2, 410, seg(t, 2.1, 2.3));
  } else if (t < 5.5) {
    wallpaper(); const at = bigShot(PIC.play, ease(seg(t, 3.5, 5.5)), [190, 470], [430, 470]);
    if (t < 4.5) ringAt(at, 18, 385, 280, 244, seg(t, 3.6, 3.8), t); else ringAt(at, 311, 385, 278, 244, seg(t, 4.5, 4.7), t);
    title(t < 4.5 ? 'Bird Stack' : 'Egg Toss', 360, { size: 96 }); chip(t < 4.5 ? 'Your tallest stack is saved' : 'Every fifth catch is golden', W / 2, 410);
  } else {
    // the party, cut on the beat
    const p = t < 6.5 ? 0 : t < 7.5 ? 1 : t < 8.5 ? 2 : 3;
    if (p === 0) picture(PIC.partyIn, [262, 0, 540, 534], 2, 0, 400, { fill: true });
    else if (p === 1) picture(PIC.partyMid, [262, 150, 540, 384], 2, 0, 520, { fill: true });
    else if (p === 2) picture(PIC.dj, [0, 0, 520, 320], 2, 20, 560, { fill: true });
    else picture(PIC.party, [372, 0, 908, 760], 1, 86, 560, { fill: true });
    title(['Flock Party', 'Every bird dances', 'Phoenix DJ + Boombox', 'Ten seconds of party'][p], 300, { size: p ? 84 : 110, dark: true });
    if (p === 0) chip('After a big task, or Play: Dance now', W / 2, 340, seg(t, 5.6, 5.9), { bg: 'rgba(255,255,255,.92)' });
  }
  if (t === 0) { cue('fun', 0.15, 'key'); cue('fun', 0.25, 'key'); cue('fun', 0.3, 'swirl'); cue('fun', 2.25, 'click'); cue('fun', 2.4, 'click'); cue('fun', 2.45, 'chirp', 'chicken'); cue('fun', 2.5, 'note'); cue('fun', 3.5, 'whoosh'); cue('fun', 4.5, 'tick'); cue('fun', 5.5, 'party'); }
};

// 11. The window: Flock (big, panned), connect your AI (birds fly in, the home lights up), Settings, light and dark, privacy.
SHOT.window = (t) => {
  if (t < 1.8) {
    BASE(); wallpaper(); const at = bigShot(PIC.flock, ease(seg(t, 0, 1.8)), [262, 240], [300, 330]);
    ringAt(at, 12, 170, 876, 62, seg(t, 0.15, 0.35) * (t < 1.0 ? 1 : 0), t); ringAt(at, 70, 298, 150, 24, seg(t, 1.0, 1.2), t);
    title('Flock · Play · Settings', 300, { size: 76 }); chip(t < 1.0 ? 'Needs you: Take me there' : 'Working now, in blue', W / 2, 360, 1);
  } else if (t < 3.3) {
    const n = 4, lt = t - 1.8;
    WIDE(0.9 - 0.4 * ease(seg(lt, 0, 1.5))); wallpaper();
    const len = lerp(26, LEN, ease(seg(lt, 0.0, 0.5)));
    const birds = flyIn(flockBirds().map((b) => ({ ...b, you: false })), lt, 0.1, LEN, 0.18);
    perchScene({ home: 'ufo', perchLen: len, working: lt > 0.25, needs: lt > 0.9, birds });
    title('Connect your AI', 300, { size: 96 });
    APPS.forEach((a, i) => chip(a, i % 2 ? 760 : 320, 360 + Math.floor(i / 2) * 100, easeOut(seg(lt, 0.25 + i * 0.18, 0.45 + i * 0.18))));
  } else if (t < 4.3) {
    BASE(); wallpaper(); const at = bigShot(PIC.settings, ease(seg(t, 3.3, 4.3)), [160, 450], [330, 450], { cover: [[33, 186, 305, 24, '#ffffff']] });
    ringAt(at, 330, 245, 90, 22, seg(t, 3.4, 3.55), t); ringAt(at, 330, 330, 90, 22, seg(t, 3.55, 3.7), t); ringAt(at, 330, 488, 82, 34, seg(t, 3.7, 3.85), t);
    title('One tap to connect', 300, { size: 88 }); chip(APPS.join(' · '), W / 2, 360, 1, { size: 32 });
  } else if (t < 5.3) {
    BASE(); wallpaper();
    const k = ease(seg(t, 4.3, 5.3)), wipe = ease(seg(t, 4.45, 5.0));
    bigShot(PIC.flock, k, [262, 260], [300, 330]);
    if (wipe > 0) bigShot(PIC.dark, k, [262, 260], [300, 330], { clipX: Math.round(W * wipe), noShadow: true });
    title('Light and dark', 300, { size: 96 });
  } else {
    WIDE(0.9); wallpaper();
    perchScene({ home: 'ufo', perchLen: LEN, working: true, birds: flockBirds() });
    const a = seg(t, 5.3, 5.6);
    g.save(); g.globalAlpha = a; g.fillStyle = 'rgba(255,255,255,.94)'; g.shadowColor = 'rgba(20,30,50,.2)'; g.shadowBlur = 40; rrect(90, 150, 900, 380, 36); g.fill(); g.restore();
    g.save(); g.globalAlpha = a; g.fillStyle = INKC; g.textAlign = 'left'; g.textBaseline = 'top';
    g.font = '700 58px "Space Grotesk"'; g.fillText('Private by design', 140, 192);
    g.font = '600 38px Inter'; g.fillStyle = '#3b4a60';
    ['Reads only what each app says it is doing.', 'Never sees your messages, code or files.', 'Never approves anything for you.'].forEach((l, k) => g.fillText(l, 140, 284 + k * 74));
    g.restore();
  }
  if (t === 0) {
    cue('window', 0, 'whoosh'); cue('window', 1.8, 'whoosh'); cue('window', 1.9, 'slide');
    for (let i = 0; i < 4; i++) { cue('window', 1.9 + i * 0.18, 'flap', FLOCK[i].kind); cue('window', 2.75 + i * 0.18, 'chirp', FLOCK[i].kind); cue('window', 2.05 + i * 0.18, 'tick'); }
    cue('window', 3.3, 'whoosh'); cue('window', 4.3, 'whoosh'); cue('window', 5.3, 'whoosh');
  }
};

// 12. End card: the flock flies home, the UFO lights up, the name.
SHOT.end = (t) => {
  WIDE(0.55 + 0.4 * ease(seg(t, 0, 3))); wallpaper();
  const len = lerp(26, LEN, ease(seg(t, 0.0, 0.45)));
  const birds = flyIn(flockBirds().map((b) => ({ ...b, you: false })), t, 0.05, LEN, 0.14, { x: 1290, y: 200 });
  perchScene({ home: 'ufo', perchLen: len, working: t > 0.2, needs: t > 1.0, birds });
  const a = easeOut(seg(t, 0.5, 1.0));
  g.save(); g.translate(0, (1 - a) * 24); title(NAME, 300, { size: 150, a }); g.restore();
  g.save(); g.globalAlpha = seg(t, 0.9, 1.2); g.font = '700 44px Inter'; const w = g.measureText('Coming soon').width + 80;
  g.fillStyle = INKC; rrect(W / 2 - w / 2, 370, w, 92, 46); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Coming soon', W / 2, 418); g.restore();
  if (t === 0) { cue('end', 0, 'whoosh'); for (let i = 0; i < 4; i++) { cue('end', 0.05 + i * 0.14, 'flap', FLOCK[i].kind); cue('end', 0.9 + i * 0.14, 'chirp', FLOCK[i].kind); } cue('end', 1.0, 'sparkle'); }
};

// ---------------------------------------------------------------- frame driver
function shotAt(T) { for (const [id, d] of SHOTS) if (T < START[id] + d) return id; return SHOTS[SHOTS.length - 1][0]; }
function draw(f) {
  const T = f / FPS, id = shotAt(T), t = T - START[id];
  NOW = T * 1000;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.imageSmoothingEnabled = false; g.clearRect(0, 0, W, H);
  SHOT[id](Math.round(t * 1000) / 1000);
  const cap = (VO[id] ?? []).find(([a, b]) => t >= a && t < b);
  if (cap && cap[2]) caption(cap[2], seg(t, cap[0], cap[0] + 0.12));
}
window.FILM = {
  FPS, W, H, frames: Math.round(TOTAL * FPS), TOTAL, START, SHOTS, VO,
  async ready() {
    await Promise.all([document.fonts.load('700 50px Inter'), document.fonts.load('800 20px Inter'), document.fonts.load('600 20px Inter'), document.fonts.load('700 50px "Space Grotesk"'),
      document.fonts.load('700 11px Silkscreen'), document.fonts.load('26px VT323')]);
    await loadPics();
    for (const [id] of SHOTS) { CUES.length = CUES.length; SHOT[id](0); } // collect sound cues (each shot registers them at t = 0)
    return { frames: this.frames, cues: CUES.slice().sort((a, b) => a[0] - b[0]) };
  },
  async frame(f) {
    for (let k = 0; k < 6; k++) { PENDING = []; draw(f); if (!PENDING.length) break; await Promise.all(PENDING); }
    return cv.toDataURL('image/png');
  },
};
