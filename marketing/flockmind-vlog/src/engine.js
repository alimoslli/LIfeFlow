// Flockmind film engine (9:16, 1080x1920, 30 fps).
// The desktop is a 1536 x 960 pt world (16:10; 3840 x 2400 px at 2.5x). A virtual 9:16 camera draws it straight into the
// frame at any zoom, so text stays vector-sharp. Every bird, home, perch, label and sign is drawn by the app's own code
// (app-core.js / app-ui.js, extracted verbatim from the live preview page); birds are sampled at exact times and drawn
// with nearest-neighbour. The desktop, windows, camera, depth, glow and type are the film's own layer.
'use strict';
const FPS = 30, W = 2940, H = 1912;
const cv = document.getElementById('c');
const OUT = cv.getContext('2d');
const mk = (w = W, h = H) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const BACK = null;
let g = OUT;
const UI = makeAppUI();
let NOW = 0; // ms: the clock the app's drawing code reads
performance.now = () => NOW;

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const easeOut = (k) => 1 - Math.pow(1 - k, 3);
const expo = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k < 0.5 ? Math.pow(2, 20 * k - 10) / 2 : (2 - Math.pow(2, -20 * k + 10)) / 2);
const backOut = (k, s = 1.6) => 1 + (s + 1) * Math.pow(k - 1, 3) + s * Math.pow(k - 1, 2);
const EASE = { linear: (k) => k, ease, easeOut, expo, backOut, sine: (k) => 0.5 - Math.cos(Math.PI * k) / 2 };

// ---------------------------------------------------------------- world + camera
const SCR = { w: 1470, h: 956 };
const HS = 1;            // Flockmind's home, perch and birds: 1 app point = 1.25 desktop points ("Normal" bird size)
let HOME_RIGHT = 1470;    // the home's right side, on the screen's right edge
let PERCH_Y = 335;
let BU = 2.0;               // bird sprite unit in app pt (the Mac app draws perched birds 1.25x the preview's 1.6)        // where the birds stand
let cam = { Z: 2, cx: 735, cy: 478 };
const sx = (wx) => (wx - cam.cx) * cam.Z + W / 2;
const sy = (wy) => (wy - cam.cy) * cam.Z + (cam.fy ?? H / 2);
const P = (v) => v * cam.Z;
const toWorld = (x, y) => ({ x: (x - W / 2) / cam.Z + cam.cx, y: (y - (cam.fy ?? H / 2)) / cam.Z + cam.cy });
function rrect(x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
// Camera keys: [T, Z, cx, cy, easeIntoThisKey]. 'cut' jumps. Zoom interpolates in log space so it feels even.
function camAt(keys, T) {
  if (T <= keys[0][0]) return { Z: keys[0][1], cx: keys[0][2], cy: keys[0][3] };
  for (let i = 1; i < keys.length; i++) {
    const [t1, Z1, x1, y1, e] = keys[i], [t0, Z0, x0, y0] = keys[i - 1];
    if (T < t1) {
      if (e === 'cut') return { Z: Z0, cx: x0, cy: y0 };
      const k = (EASE[e] ?? ease)(seg(T, t0, t1)), Z = Math.exp(lerp(Math.log(Z0), Math.log(Z1), k));
      // Keep the zoom anchored: interpolate the centre so the move reads as one glide.
      return { Z, cx: lerp(x0, x1, k), cy: lerp(y0, y1, k) };
    }
  }
  const l = keys[keys.length - 1]; return { Z: l[1], cx: l[2], cy: l[3] };
}

// ---------------------------------------------------------------- sound cues (collected while drawing at t = 0 of each part)
const CUES = [];
function cue(T, kind, arg) { CUES.push([+T.toFixed(3), kind, arg ?? null]); }

// ---------------------------------------------------------------- wallpaper: deep gradient with soft light (our own design)
function wallpaper(par) {
  const oy = (cam.cy - par.y) * 0.7, Y = (y) => sy(y + oy);
  const gr = g.createLinearGradient(0, Y(0), 0, Y(SCR.h));
  gr.addColorStop(0, '#07080c'); gr.addColorStop(0.55, '#0b0d14'); gr.addColorStop(1, '#0d0f16');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
}

// ---------------------------------------------------------------- the menu bar (our own design; no menu-bar bird: its look isn't in the brief)
function menuBar(par, app = 'Terminal', clock = 'Tue 10:14 AM') {
  const h = P(24), top = sy(0); if (top + h < 0) return;
  g.fillStyle = 'rgba(8,10,22,.55)'; g.fillRect(0, top, W, h); g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(0, top + h - 1, W, 1);
  g.textBaseline = 'middle'; const my = top + h / 2 + P(0.5);
  g.fillStyle = '#eef0f8'; rrect(sx(14), my - P(5), P(10), P(10), P(3)); g.fill();
  let x = sx(34); g.font = SANS(13, 700); g.fillStyle = '#f2f4fa'; g.fillText(app, x, my); x += g.measureText(app).width + P(18);
  g.font = SANS(13, 500); g.fillStyle = 'rgba(230,234,245,.85)';
  for (const m of ['Shell', 'Edit', 'View', 'Window', 'Help']) { g.fillText(m, x, my); x += g.measureText(m).width + P(17); }
  g.textAlign = 'right'; g.font = SANS(13, 600); g.fillStyle = '#f2f4fa'; const right = sx(SCR.w - 14); g.fillText(clock, right, my);
  const bx = right - g.measureText(clock).width - P(42);
  g.strokeStyle = '#eef0f8'; g.lineWidth = P(1.1); rrect(bx, my - P(5), P(22), P(10), P(2.6)); g.stroke(); g.fillStyle = '#eef0f8'; g.fillRect(bx + P(2), my - P(3), P(14), P(6)); g.fillRect(bx + P(23), my - P(2), P(1.4), P(4));
  g.textAlign = 'left';
}

// ---------------------------------------------------------------- windows (dark glass, our own chrome)
const MONO = (pt, w = 400) => `${w} ${P(pt)}px "JetBrains Mono", monospace`;
const SANS = (pt, w = 500) => `${w} ${P(pt)}px Inter, sans-serif`;
const TC = { txt: '#d9deea', dim: '#6c7494', path: '#7ea4ff', prompt: '#9b8cff', ok: '#7ee0a8', warn: '#ffcf6b', ask: '#ffffff', bar: '#ffb454', tool: '#8fd3ff' };
// win: { x, y, w, h, title, depth (0.9..1), alpha, scale, focus, draw(win, ox, oy) }
function windowFrame(win, par) {
  if ((win.alpha ?? 1) <= 0) return;
  const d = win.depth ?? 1, ox = (cam.cx - par.x) * (1 - d), oy = (cam.cy - par.y) * (1 - d);
  const sc = win.scale ?? 1, cxw = win.x + win.w / 2, cyw = win.y + win.h / 2;
  g.save(); g.globalAlpha = win.alpha ?? 1;
  g.translate(sx(cxw + ox), sy(cyw + oy)); g.scale(sc, sc); g.translate(-sx(cxw + ox), -sy(cyw + oy));
  const x = sx(win.x + ox), y = sy(win.y + oy), w = P(win.w), h = P(win.h), r = P(11);
  g.save(); g.shadowColor = 'rgba(0,0,8,.6)'; g.shadowBlur = P(30); g.shadowOffsetY = P(12);
  rrect(x, y, w, h, r); g.fillStyle = win.bg ?? 'rgba(14,16,26,.94)'; g.fill(); g.restore();
  if (win.focus) { g.save(); g.globalAlpha *= win.focus; g.shadowColor = 'rgba(130,150,255,.55)'; g.shadowBlur = P(26); rrect(x, y, w, h, r); g.strokeStyle = 'rgba(150,165,255,.55)'; g.lineWidth = P(1); g.stroke(); g.restore(); }
  g.save(); rrect(x, y, w, h, r); g.clip();
  g.fillStyle = 'rgba(255,255,255,.035)'; g.fillRect(x, y, w, P(28)); g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x, y + P(28), w, P(0.8));
  g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x, y + 1, w, 1);
  const active = win.active ?? true;
  for (let k = 0; k < 3; k++) { g.fillStyle = active ? ['#ec6a5e', '#f4bf4f', '#61c554'][k] : 'rgba(255,255,255,.16)'; g.globalAlpha = (win.alpha ?? 1) * (active ? 0.9 : 1); g.beginPath(); g.arc(x + P(16 + k * 18), y + P(14), P(5.2), 0, 7); g.fill(); }
  g.globalAlpha = win.alpha ?? 1;
  g.fillStyle = active ? '#c6cce0' : '#7d849c'; g.font = SANS(12, 600); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(win.title, x + w / 2, y + P(14.5)); g.textAlign = 'left';
  win.draw?.(win, ox, oy);
  g.restore();
  g.save(); rrect(x + 0.5, y + 0.5, w - 1, h - 1, r); g.strokeStyle = 'rgba(255,255,255,.09)'; g.lineWidth = 1; g.stroke(); g.restore();
  g.restore();
}
// Terminal text. lines: [{ at, segs: [[text, colour, weight?]], type: cps (typed char by char), bar: colour }]; T = now (s)
function termText(win, ox, oy, lines, T, o = {}) {
  const lh = o.lh ?? 19, pt = o.pt ?? 12.5, x0 = win.x + ox + 16, top = win.y + oy + 28 + 22;
  const shown = lines.filter((l) => T >= l.at);
  const maxRows = Math.floor((win.h - 50) / lh), from = Math.max(0, shown.length - maxRows);
  g.textBaseline = 'middle';
  shown.slice(from).forEach((l, i) => {
    const y = sy(top + i * lh); let x = sx(x0);
    if (l.bar) { g.fillStyle = l.bar; g.fillRect(sx(x0 - 8), y - P(lh / 2 - 2), P(2.5), P(lh - 4)); }
    let budget = l.type ? Math.floor((T - l.at) * l.type) : 1e9;
    for (const [s, c, wgt] of l.segs) {
      if (budget <= 0) break;
      const part = s.slice(0, budget); budget -= s.length;
      g.font = MONO(pt, wgt ?? 400); g.fillStyle = c; g.fillText(part, x, y); x += g.measureText(part).width;
    }
    const typing = l.type && budget <= 0 && T - l.at < l.segs.reduce((n, s) => n + s[0].length, 0) / l.type + 0.05;
    if (l.caret && (typing || (l.caretUntil == null || T < l.caretUntil))) {
      if (typing || Math.floor(T * 2.2) % 2 === 0) { g.fillStyle = l.caret; g.fillRect(x + P(1), y - P(7), P(7.5), P(14)); }
    }
  });
}
// A spinner line for a running agent.
const SPIN = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏';
const spin = (T) => SPIN[Math.floor(T * 12) % 10];

// ---------------------------------------------------------------- birds: the app's birdSvg, frozen at time t
const IMGS = new Map(); let PENDING = [];
function svgImage(svg) {
  let im = IMGS.get(svg);
  if (!im) { im = new Image(); im._p = new Promise((r) => { im.onload = r; im.onerror = r; }); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); IMGS.set(svg, im); if (IMGS.size > 3000) IMGS.clear(); }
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
// U = screen px per sprite unit. Holds use even U (every half-unit sprite pixel is whole); moving shots may be fractional.
function birdImage(kind, mood, eggs, helpers, t, U, vb = [0, -4, 68, 34]) {
  const svg = PerchBirds.birdSvg(kind, mood, eggs, helpers, true).replace('viewBox="0 0 68 30"', `viewBox="${vb.join(' ')}" width="${(vb[2] * U).toFixed(2)}" height="${(vb[3] * U).toFixed(2)}"`);
  return svgImage(freeze(svg, t));
}
function drawBird({ kind, mood = 'working', eggs = 0, helpers = 0, t = 0, cx, feetY, U, alpha = 1 }) {
  const im = birdImage(kind, mood, eggs, helpers, t, U); if (!im) return;
  g.save(); g.globalAlpha = alpha; g.imageSmoothingEnabled = false;
  g.drawImage(im, Math.round(cx - 13 * U), Math.round(feetY - 32 * U)); g.restore();
}

// Out of juice: the app's knockedOut() drawing (on its back, X eyes, tongue out).
function drawKnockedOut(kind, cx, feetY, U) {
  const im = birdImage(kind, 'still', 0, 0, 0, U, [3, 4, 20, 26]); if (!im) return;
  UI.sprites[kind + 'still'] = im; UI.set(g, cam.Z * HS);
  g.save(); g.imageSmoothingEnabled = false; UI.knockedOut(kind, Math.round(cx - 10 * U), Math.round(feetY - 24 * U), 20 * U, 26 * U); g.restore();
}

// ---------------------------------------------------------------- the home, perch, birds, labels and sign (the preview page's frame(), on our camera)
function pxAt(hx, hy, Pp) {
  return (x, y, c, w = 1, h = 1) => {
    const X0 = Math.round(hx + x * Pp), Y0 = Math.round(hy + y * Pp);
    let X1 = Math.round(hx + (x + w) * Pp), Y1 = Math.round(hy + (y + h) * Pp);
    if (X1 <= X0) X1 = X0 + 1; if (Y1 <= Y0) Y1 = Y0 + 1;
    g.fillStyle = c; g.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
  };
}
const rollAt = (t, down, up = 1e9) => (t < down ? 0 : t < up ? 1 - Math.pow(0.86, 60 * (t - down)) : Math.pow(0.86, 60 * (t - up)) * (1 - Math.pow(0.86, 60 * (up - down))));
// Geometry in desktop points (so the film can aim the camera and the pointer at things).
function homeGeo(home, perchLen) {
  const T = PERCHES[home], Pd = 2 * HS, hxW = HOME_RIGHT - 24 * Pd, x1W = hxW + T.x * Pd, x0W = x1W - perchLen * HS - T.x * Pd;
  const slot = (n, i) => x0W + (30 + i * (perchLen - 50) / (n - 1 + 0.3)) * HS; // the preview's slot formula, in app points
  const sw = Math.min(330, perchLen - 24) * HS, signX = (x0W + x1W) / 2 - sw / 2, signY = PERCH_Y + (22 / 1.5) * HS + 6 / 2.5;
  return { hxW, x0W, x1W, slot, sign: { x: signX, y: signY, w: sw } };
}
// o: { home, perchLen, working, needs, n, birds: [{ kind, name, short, c, slot, mood, helpers, eggs, at:{x,y} world, label:{flag,text}, pop, hidden, alpha }],
//      hover (index), sign: { roll, name, c, text, who } }
function perchScene(o) {
  const Zh = cam.Z * HS, T = PERCHES[o.home], Pp = 2 * Zh, K = 0.625 * Zh, U = BU * Zh;
  const G = homeGeo(o.home, o.perchLen), perchY = sy(PERCH_Y), hx = sx(G.hxW), hy = perchY - T.y * Pp;
  const x1 = sx(G.x1W), x0 = sx(G.x0W);
  const st = { working: o.working, needs: !!o.needs };
  if (o.perchLen > 0) { g.save(); g.translate(x1, perchY); g.scale(K, K); T.beam(g, -(x1 - x0) / K, 0, 0, NOW, st); g.restore(); }
  g.imageSmoothingEnabled = false;
  HOMES[o.home].draw(pxAt(hx, hy, Pp), { t: NOW, working: o.working, needs: !!o.needs, eggs: o.eggs ?? 0 });
  const n = o.n ?? o.birds.length, slots = o.birds.map((b, i) => sx(G.slot(n, b.slot ?? i)));
  const feet = perchY - 3 * Zh + 1;
  o.birds.forEach((b, i) => {
    if (b.hidden) return;
    const cx = b.at ? sx(b.at.x) : b.x != null ? sx(b.x) : slots[i], fy = (b.at ? sy(b.at.y) : feet) - (b.hop ?? 0) * Zh;
    if (b.out) drawKnockedOut(b.kind, cx, fy, U);
    else drawBird({ kind: b.kind, mood: b.mood ?? 'working', eggs: b.eggs ?? 0, helpers: b.helpers ?? 0, t: NOW / 1000 + (b.dt ?? i * 0.37), cx, feetY: fy, U, alpha: b.alpha ?? 1 });
  });
  // Labels: the bird you point at, your chat's bird ("You"), and a bird that needs you.
  UI.set(g, Zh); UI.setBattery(o.battery ?? null);
  const look = UI.LOOK[o.home], ends = [-1e9, -1e9, -1e9];
  o.birds.forEach((b, i) => {
    if (b.hidden || !(b.you || o.hover === i || b.label)) return;
    const pop = b.pop == null ? 1 : easeOut(clamp(b.pop)); if (pop <= 0) return;
    const flag = b.label?.flag ?? '', text = b.label?.text ?? b.short, name = b.you ? 'You · ' + b.name : b.name;
    const cx = b.at ? sx(b.at.x) : slots[i], fy = b.at ? sy(b.at.y) : feet;
    const w = UI.measure(name, text, look), left = cx - w / 2;
    let level = b.at ? 0 : ends.findIndex((e) => left > e + 8); if (level < 0) level = ends.indexOf(Math.min(...ends));
    const headTop = fy - 31 * Zh * BU / 1.6, top = headTop - 10 - level * 36 * Zh;
    g.save(); g.translate(0, Math.round((1 - pop) * 14 * Zh)); g.globalAlpha = pop;
    UI.label(cx, top, headTop, name, text, look, 'placard', flag, b.c);
    g.restore(); if (!b.at) ends[level] = left + w;
  });
  // The sign: a little scroll under the perch, or rolled down with a question / usage warning.
  const s = o.sign ?? { roll: 0 }, roll = s.roll ?? 0;
  const sw = Math.min(330 * Zh, (o.perchLen - 24) * Zh), sxp = Math.round((x0 + x1) / 2 - sw / 2), syp = Math.round(perchY + 22 * Zh / 1.5 + 6 * cam.Z / 2.5);
  const text = s.text ?? '', unitsW = sw / K, lines = wrap(g, unitsW - 30, text || 'x', false).length, unitsH = 46 + lines * 27 + 14, shH = unitsH * K;
  const rope = HOMES[o.home].rope, rollY = syp + roll * shH;
  const u = cam.Z / 2.5; // the roller's pixel sizes in the preview are screen px at 1.5x; scale them with the camera
  if (roll > 0.01) {
    if (rope) { g.fillStyle = rope; g.fillRect(sxp + 14 * u, perchY + 6 * u, 3 * u, syp - perchY - 6 * u); g.fillRect(sxp + sw - 17 * u, perchY + 6 * u, 3 * u, syp - perchY - 6 * u); }
    g.save(); g.beginPath(); g.rect(sxp - 30, syp - 30, sw + 60, shH * roll + 30); g.clip();
    g.translate(sxp, syp); g.scale(K, K); HOMES[o.home].sign(g, 0, 0, unitsW, unitsH, s.name, text, s.c); g.restore();
  }
  if (Math.min(330, o.perchLen - 24) >= 100 && (roll > 0.01 || o.scroll)) { // the kit's drawSignboard: no sign under a short perch
    const rw = roll > 0.01 ? sw + 8 * u : 54 * Zh, rx = roll > 0.01 ? sxp - 4 * u : Math.round((x0 + x1) / 2 - rw / 2), ry = roll > 0.01 ? rollY - 2 * u : perchY + 18 * u;
    if (roll <= 0.01 && rope) { g.fillStyle = rope; g.fillRect(rx + 8 * u, perchY + 6 * u, 2 * u, ry - perchY - 6 * u); g.fillRect(rx + rw - 10 * u, perchY + 6 * u, 2 * u, ry - perchY - 6 * u); }
    g.fillStyle = '#2a2433'; g.fillRect(rx - 3 * u, ry - 1 * u, rw + 6 * u, 10 * u); g.fillStyle = look.edge === '#2a2433' ? look.trim : look.edge; g.fillRect(rx, ry + 1 * u, rw, 6 * u); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(rx, ry + 1 * u, rw, 2 * u);
    g.fillStyle = '#2a2433'; g.fillRect(rx - 7 * u, ry - 3 * u, 5 * u, 14 * u); g.fillRect(rx + rw + 2 * u, ry - 3 * u, 5 * u, 14 * u);
    if (roll <= 0.01) { g.fillStyle = look.trim; g.fillRect(rx + rw / 2 - 4 * u, ry + 9 * u, 8 * u, 5 * u); g.fillStyle = '#2a2433'; g.fillRect(rx + rw / 2 - 1 * u, ry + 14 * u, 2 * u, 4 * u); }
    if (s.who != null && roll > 0.5 && !o.birds[s.who]?.at) { const wx = slots[s.who]; g.fillStyle = s.c; g.beginPath(); g.moveTo(wx - 6 * u, perchY + 10 * u); g.lineTo(wx + 6 * u, perchY + 10 * u); g.lineTo(wx, perchY + 4 * u); g.fill(); }
  }
  return { slots, perchY, x0, x1, hx, hy, sign: { x: sxp, y: syp, w: sw, h: shH * roll } };
}

// ---------------------------------------------------------------- the pointer (our own arrow), with eased, overshooting moves
function cursor(wx, wy, press = 0, scale = 1) {
  const x = sx(wx), y = sy(wy), s = 1.7 * scale;
  if (press > 0 && press < 1) { g.save(); g.strokeStyle = `rgba(200,210,255,${0.8 * (1 - press)})`; g.lineWidth = 3.5; g.beginPath(); g.arc(x, y, 10 + 46 * easeOut(press), 0, 7); g.stroke(); g.restore(); }
  const squash = press > 0 && press < 0.35 ? 0.86 : 1;
  g.save(); g.translate(x, y); g.scale(s * squash, s * squash);
  g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 25); g.lineTo(6.2, 19.4); g.lineTo(10.6, 29); g.lineTo(14.6, 27.2); g.lineTo(10.3, 17.8); g.lineTo(18.4, 17.8); g.closePath();
  g.fillStyle = '#0b0c10'; g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.lineJoin = 'round'; g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 6; g.shadowOffsetY = 2; g.stroke(); g.shadowColor = 'transparent'; g.fill(); g.restore();
}
// A path between points with an eased arrival and a little overshoot (like a hand settling the mouse).
function glide(T, t0, t1, a, b, over = 0.06) {
  const k = seg(T, t0, t1); if (k <= 0) return { ...a }; if (k >= 1) return { ...b };
  const e = backOut(k, 1.2 + over * 10), bend = Math.sin(Math.PI * k) * 0.08;
  const dx = b.x - a.x, dy = b.y - a.y;
  return { x: a.x + dx * e - dy * bend, y: a.y + dy * e + dx * bend };
}

// ---------------------------------------------------------------- type (one family: Inter / Inter Display)
function textLines(text, maxW, font) {
  g.font = font; const out = []; let line = '';
  for (const word of text.split(' ')) { const next = line ? line + ' ' + word : word; if (g.measureText(next).width > maxW && line) { out.push(line); line = word; } else line = next; }
  out.push(line); return out;
}
// Words rise and sharpen in one after another.
function revealWords(text, cx, y, font, t, o = {}) {
  g.save(); g.font = font; g.textBaseline = 'alphabetic';
  const words = text.split(' '), sp = g.measureText(' ').width, ws = words.map((w) => g.measureText(w).width);
  let x = cx - (ws.reduce((a, b) => a + b, 0) + sp * (words.length - 1)) / 2;
  words.forEach((w, i) => {
    const k = easeOut(seg(t, i * (o.stagger ?? 0.05), i * (o.stagger ?? 0.05) + (o.dur ?? 0.35))) * (o.alpha ?? 1);
    if (k > 0) {
      g.globalAlpha = k; g.fillStyle = o.color ?? '#fff';
      if (o.glow) { g.shadowColor = o.glow; g.shadowBlur = 30; }
      g.filter = k < 0.98 ? `blur(${((1 - k) * 8).toFixed(1)}px)` : 'none';
      g.fillText(w, x, y + (1 - k) * (o.rise ?? 26));
      g.filter = 'none';
    }
    x += ws[i] + sp;
  });
  g.restore();
}
// Voiceover captions: a soft glass pill low in the frame (clear of phone UI), words easing in.
function caption(text, t, tOut) {
  if (!text) return;
  const font = '600 48px Inter', ls = textLines(text, 860, font), lh = 62, h = ls.length * lh + 40, y = 1470 - h;
  const a = Math.min(easeOut(seg(t, 0, 0.18)), 1 - seg(t, tOut - 0.15, tOut));
  if (a <= 0) return;
  g.font = font; const wmax = Math.max(...ls.map((l) => g.measureText(l).width)) + 64;
  g.save(); g.globalAlpha = a;
  // frosted backdrop: the frame behind, blurred
  g.save(); rrect(W / 2 - wmax / 2, y, wmax, h, 30); g.clip(); g.filter = 'blur(18px)'; g.drawImage(cv, 0, 0); g.filter = 'none'; g.fillStyle = 'rgba(8,10,24,.55)'; g.fillRect(0, 0, W, H); g.restore();
  g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1.5; rrect(W / 2 - wmax / 2 + 0.75, y + 0.75, wmax - 1.5, h - 1.5, 30); g.stroke();
  g.restore();
  ls.forEach((l, k) => revealWords(l, W / 2, y + 20 + k * lh + 46, font, t - k * 0.12, { stagger: 0.035, dur: 0.28, rise: 14, alpha: a }));
}
// Title card: no box, Inter Display 600, fixed baseline 260 px above the bottom edge.
function titleCard(text, t, dur, size = 78) {
  const a = Math.min(1, 1 - seg(t, dur - 0.18, dur)); if (t < 0 || a <= 0) return;
  g.save(); g.letterSpacing = `${(-0.02 * size).toFixed(1)}px`; g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 24;
  revealWords(text, W / 2, H - 260, `600 ${size}px "Inter Display"`, t, { stagger: 0.06, dur: 0.32, rise: 22, alpha: a });
  g.restore();
}
// A small sharp card showing one line of a terminal (a close-up of the real window).
function termCard(cx, y, title, segs, n, a, o = {}) {
  if (a <= 0) return;
  const f = o.font ?? 34, w = o.w ?? 800, h = Math.round(f * 4.1), x = Math.round(cx - w / 2), k = easeOut(clamp(a));
  g.save(); g.globalAlpha = clamp(a); g.translate(0, (1 - k) * 22);
  g.shadowColor = 'rgba(0,0,0,.65)'; g.shadowBlur = 50; g.shadowOffsetY = 16; rrect(x, y, w, h, 22); g.fillStyle = 'rgba(16,18,28,.96)'; g.fill(); g.shadowColor = 'transparent';
  g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1.5; g.stroke(); g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x + 22, y + 1, w - 44, 1);
  for (let k2 = 0; k2 < 3; k2++) { g.fillStyle = ['#ec6a5e', '#f4bf4f', '#61c554'][k2]; g.beginPath(); g.arc(x + 30 + k2 * 24, y + 30, 7.5, 0, 7); g.fill(); }
  g.font = `600 ${Math.round(f * 0.7)}px Inter`; g.fillStyle = '#8f97b3'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(title, x + w / 2, y + 31); g.textAlign = 'left';
  let left = n, tx = x + 26;
  for (const [s2, c, wt] of segs) { const part = s2.slice(0, Math.max(0, left)); left -= s2.length; g.font = `${wt ?? 500} ${f}px "JetBrains Mono"`; g.fillStyle = c; g.fillText(part, tx, y + h * 0.66); tx += g.measureText(part).width; }
  if (o.caret && Math.floor(NOW / 220) % 2 === 0) { g.fillStyle = '#e9edf7'; g.fillRect(tx + 3, y + h * 0.66 - f * 0.55, f * 0.5, f * 1.1); }
  g.restore();
}
function wordmark(t, y = 300, size = 132) {
  const a = seg(t, 0, 0.5);
  if (a <= 0) return;
  g.save();
  const rg = g.createRadialGradient(W / 2, y - size * 0.35, 0, W / 2, y - size * 0.35, 520); rg.addColorStop(0, `rgba(110,120,255,${0.32 * a})`); rg.addColorStop(1, 'rgba(110,120,255,0)');
  g.fillStyle = rg; g.fillRect(0, 0, W, H); g.restore();
  revealWords('Flockmind', W / 2, y, `700 ${size}px "Inter Display"`, t, { dur: 0.6, rise: 30, glow: 'rgba(140,150,255,.6)' });
}

// ---------------------------------------------------------------- post: depth of field, bloom, motion blur, grade
// layers: back = wallpaper + windows (blur bb), front = home/perch/birds/pointer (blur fb). Motion: { dx, dy, dz } screen px / zoom ratio per frame.
function composite(drawBack, drawFront, o = {}) {
  const bctx = BACK.getContext('2d'), fctx = FRONT.getContext('2d'), hctx = HERO.getContext('2d');
  for (const c of [bctx, fctx, hctx]) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.filter = 'none'; c.clearRect(0, 0, W, H); }
  g = bctx; drawBack(); g = fctx; drawFront(); g = hctx; o.hero?.(); g = OUT;
  OUT.setTransform(1, 0, 0, 1, 0, 0); OUT.globalAlpha = 1; OUT.filter = 'none'; OUT.globalCompositeOperation = 'source-over';
  OUT.fillStyle = '#07080c'; OUT.fillRect(0, 0, W, H);
  if (o.glow) for (const gl of o.glow) { // one soft bloom behind the focal point
    const rg = OUT.createRadialGradient(gl.x, gl.y, 0, gl.x, gl.y, gl.r); rg.addColorStop(0, gl.c); rg.addColorStop(1, 'rgba(0,0,0,0)');
    OUT.fillStyle = rg; OUT.fillRect(0, 0, W, H);
  }
  OUT.filter = o.backBlur > 0.3 ? `blur(${o.backBlur.toFixed(1)}px)` : 'none'; OUT.globalAlpha = 1 - (o.backDim ?? 0); OUT.drawImage(BACK, 0, 0); OUT.filter = 'none'; OUT.globalAlpha = 1;
  if (o.glow) for (const gl of o.glow) { const rg = OUT.createRadialGradient(gl.x, gl.y, 0, gl.x, gl.y, gl.r * 0.8); rg.addColorStop(0, gl.c.replace(/[\d.]+\)$/, (m) => (parseFloat(m) * 0.5) + ')')); rg.addColorStop(1, 'rgba(0,0,0,0)'); OUT.globalCompositeOperation = 'screen'; OUT.fillStyle = rg; OUT.fillRect(0, 0, W, H); OUT.globalCompositeOperation = 'source-over'; }
  OUT.filter = o.frontBlur > 0.3 ? `blur(${o.frontBlur.toFixed(1)}px)` : 'none'; OUT.globalAlpha = 1 - (o.frontDim ?? 0); OUT.drawImage(FRONT, 0, 0); OUT.filter = 'none'; OUT.globalAlpha = 1;
  if (o.hero) OUT.drawImage(HERO, 0, 0);
  if (o.spot) { const rg = OUT.createRadialGradient(o.spot.x, o.spot.y, o.spot.r * 0.55, o.spot.x, o.spot.y, o.spot.r * 1.25); rg.addColorStop(0, 'rgba(7,8,12,0)'); rg.addColorStop(1, `rgba(7,8,12,${o.spot.a ?? 0.7})`); OUT.fillStyle = rg; OUT.fillRect(0, 0, W, H); }
  // bloom: bright things (labels, light bridge) breathe a little light
  const bl = BLOOM.getContext('2d'); bl.setTransform(1, 0, 0, 1, 0, 0); bl.clearRect(0, 0, W / 4, H / 4);
  bl.filter = 'brightness(0.7) contrast(2.6) blur(5px)'; bl.drawImage(cv, 0, 0, W / 4, H / 4); bl.filter = 'none';
  OUT.save(); OUT.globalCompositeOperation = 'screen'; OUT.globalAlpha = o.bloom ?? 0.3; OUT.imageSmoothingEnabled = true; OUT.drawImage(BLOOM, 0, 0, W, H); OUT.restore();
  // motion blur for fast camera moves (half a shutter's worth of the move); whips may smear further
  const m = o.motion;
  if (m && (Math.hypot(m.dx, m.dy) > 6 || Math.abs(Math.log(m.dz)) > 0.012)) {
    const t = TMP.getContext('2d'); t.setTransform(1, 0, 0, 1, 0, 0); t.globalAlpha = 1; t.clearRect(0, 0, W, H); t.drawImage(cv, 0, 0);
    const N = 14, len = Math.hypot(m.dx, m.dy), lim = o.whip ? 420 : 140, cap = len > lim ? lim / len : 1, lz = clamp(Math.log(m.dz), -0.18, 0.18);
    const cy = m.cy ?? H / 2;
    OUT.save();
    for (let i = 0; i < N; i++) {
      const f = (i / (N - 1) - 0.5) * 0.5, sc = Math.exp(lz * f);
      OUT.globalAlpha = 1 / (i + 1);
      OUT.setTransform(sc, 0, 0, sc, W / 2 * (1 - sc) - m.dx * f * cap, cy * (1 - sc) - m.dy * f * cap);
      OUT.imageSmoothingEnabled = true; OUT.drawImage(TMP, 0, 0);
    }
    OUT.restore();
  }
  // vignette + fine grain (stops banding on the near-black)
  OUT.save(); const vg = OUT.createRadialGradient(W / 2, H * 0.47, H * 0.3, W / 2, H * 0.5, H * 0.8); vg.addColorStop(0, 'rgba(0,0,4,0)'); vg.addColorStop(1, 'rgba(0,0,4,.5)'); OUT.fillStyle = vg; OUT.fillRect(0, 0, W, H); OUT.restore();
  grain(o.grain ?? 0.035);
  g = OUT;
}
let GRAIN_SEED = 1;
function grain(a) {
  const c = GRAIN.getContext('2d'), w = W / 2, h = H / 2;
  const id = c.createImageData(w, h), d = id.data; let s = (GRAIN_SEED = (GRAIN_SEED * 16807) % 2147483647);
  for (let i = 0; i < d.length; i += 4) { s = (s * 16807) % 2147483647; const v = (s & 255); d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  c.putImageData(id, 0, 0);
  OUT.save(); OUT.globalCompositeOperation = 'overlay'; OUT.globalAlpha = a * 2.2; OUT.imageSmoothingEnabled = false; OUT.drawImage(GRAIN, 0, 0, w, h, 0, 0, W, H); OUT.restore();
}
// Screen-space motion of the camera between T and T + 1 frame (for motion blur).
function camMotion(keys, T) {
  if (keys.some((k) => k[4] === 'cut' && Math.abs(k[0] - T) <= 1.01 / FPS)) return null;
  const a = camAt(keys, T - 0.5 / FPS), b = camAt(keys, T + 0.5 / FPS);
  return { dx: (b.cx - a.cx) * b.Z, dy: (b.cy - a.cy) * b.Z, dz: b.Z / a.Z };
}

// Two live views of the same desktop stacked in one frame (cause on top, effect below). Each part: { cam, back, front, o }.
const GAP = 14;
function splitFrame(top, bottom) {
  cam = { ...top.cam, fy: H / 4 - GAP / 4 }; composite(top.back, top.front, top.o);
  const sc = SPLIT.getContext('2d'); sc.setTransform(1, 0, 0, 1, 0, 0); sc.clearRect(0, 0, W, H); sc.drawImage(cv, 0, 0);
  cam = { ...bottom.cam, fy: H * 0.75 + GAP / 4 }; composite(bottom.back, bottom.front, bottom.o);
  OUT.save(); OUT.beginPath(); OUT.rect(0, 0, W, H / 2 - GAP / 2); OUT.clip(); OUT.drawImage(SPLIT, 0, 0); OUT.restore();
  OUT.fillStyle = '#04050b'; OUT.fillRect(0, H / 2 - GAP / 2, W, GAP);
  OUT.fillStyle = 'rgba(160,170,255,.16)'; OUT.fillRect(0, H / 2 - GAP / 2, W, 1.5); OUT.fillRect(0, H / 2 + GAP / 2 - 1.5, W, 1.5);
}

// ---------------------------------------------------------------- frame driver (the timeline defines TL = { TOTAL, draw(T), cues(), meta })
function makeFilm(TL) {
  window.FILM = {
    FPS, W, H, frames: Math.round(TL.TOTAL * FPS), TOTAL: TL.TOTAL,
    async ready() {
      await Promise.all(['700 50px Inter', '600 50px Inter', '500 50px Inter', '800 20px Inter', '700 50px "Inter Display"', '400 20px "JetBrains Mono"', '700 20px "JetBrains Mono"', '700 11px Silkscreen', '26px VT323'].map((f) => document.fonts.load(f)));
      CUES.length = 0; TL.cues();
      return { frames: this.frames, cues: CUES.slice().sort((a, b) => a[0] - b[0]), meta: TL.meta ?? {} };
    },
    async frame(f) {
      for (let k = 0; k < 8; k++) { PENDING = []; const T = f / FPS; NOW = T * 1000; TL.draw(T); if (!PENDING.length) break; await Promise.all(PENDING); }
      return cv.toDataURL('image/png');
    },
  };
}
