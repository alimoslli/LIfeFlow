// Extracted verbatim from pages/perch.html (the label, battery and knocked-out drawing).
function makeAppUI() {
  let g = null, Z = 1.5, style = "placard"; const sprites = {};
  const flock = [
    { kind: 'turkey', name: 'COO', short: 'Writing the plan', say: "Writing next week's plan with two helpers. The budget page is done; now checking the calendar for clashes. About 6 minutes left.", c: '#a0602b' },
    { kind: 'chicken', name: 'This chat', short: 'Checking the build', say: 'Checking that the new build compiles. Two of three checks passed; the Mac app is the last one.', c: '#b8342a' },
    { kind: 'cardinal', name: 'Main', short: 'Fixing sign-in', say: 'Fixing the sign-in problem: found the cause, writing the fix and a test for it now.', c: '#a3201f',
      done: 'Fixed the sign-in problem. Nothing needed from you: the fix is saved and every test passes.' },
    { kind: 'penguin', name: 'Marketing', short: 'Drafting posts', say: 'Drafting three posts for the waitlist launch, one each for TikTok, Instagram and X.', c: '#3d5a80',
      ask: 'Which launch date should the posts use: Friday or Monday?' },
  ];
  // How a label looks on each home, matching its sign.
  const LOOK = {
    honey: { bg: '#c8914f', fg: '#2a1a10', edge: '#2a2433', stick: '#8f5a32', trim: '#e2b273', name: '#5a3216' },
    rocket: { bg: '#1c2840', fg: '#f2f4f7', edge: '#9aa4b4', stick: '#6c7586', trim: '#e85a4f', name: '#ff8a7f' },
    lighthouse: { bg: '#1f3557', fg: '#f3f0e6', edge: '#d8c08a', stick: '#8f6438', trim: '#e0b04a' },
    ufo: { bg: '#0f2238', fg: '#e8f9ff', edge: '#9fe3f7', stick: '#9fe3f7', trim: '#9fe3f7', glow: true, name: '#9fe3f7' },
    balloon: { bg: '#fff4dc', fg: '#2a2433', edge: '#2a2433', stick: '#7a5a3a', trim: '#ff7a59', name: '#c2452a' },
    windmill: { bg: '#fbf8f1', fg: '#1f3557', edge: '#2f5f9a', stick: '#8a5a30', trim: '#2f5f9a' },
    treehouse: { bg: '#f3e6c8', fg: '#2a1a10', edge: '#8a5a30', stick: '#6d4a2a', trim: '#5e9e52', name: '#3f6b34' },
  };
  const homes = ['honey', 'rocket', 'lighthouse', 'ufo', 'balloon', 'windmill', 'treehouse'];
  function font(look, px) { return look.mono ? `${px * 1.25}px VT323, monospace` : `700 ${px}px Inter, sans-serif`; }
  function measure(name, text, look) {
    g.font = `800 ${8.5 * Z}px Inter, sans-serif`; const nw = g.measureText(name.toUpperCase()).width;
    g.font = font(look, 11 * Z); const tw = g.measureText(text).width;
    return Math.max(nw, tw) + 14 * Z / 1.5 * 1.4;
  }
  let battery = null;
  function label(x, top, headTop, name, text, look, kind, flag, color) {
    // kind: 'placard' (held up on a stick) or 'ribbon' (a waving banner); flag: 'needs' | 'done' | ''.
    const w = measure(name, text, look), h = 29 * Z, x0 = Math.round(x - w / 2), y0 = Math.round(top - h);
    const bg = flag === 'needs' ? '#e5483d' : flag === 'done' ? '#23955a' : flag === 'out' ? '#5b5470' : look.bg, fg = flag ? '#fff' : look.fg;
    const t = performance.now() / 300, wave = sx => kind === 'ribbon' ? Math.sin(t + sx / 18) * 1.5 : 0;
    if (kind === 'placard') {
      g.fillStyle = '#2a2433'; g.fillRect(x - 2.5, y0 + h, 5, headTop - (y0 + h) + 4);
      g.fillStyle = look.stick; g.fillRect(x - 1.5, y0 + h, 3, headTop - (y0 + h) + 3);
      g.fillStyle = '#2a2433'; g.fillRect(x0 - 2, y0 - 2, w + 4, h + 4);
      g.fillStyle = bg; g.fillRect(x0, y0, w, h);
      g.fillStyle = flag ? 'rgba(255,255,255,.25)' : look.trim; g.fillRect(x0, y0, w, 2);
    } else {
      const seg = 6;
      for (let sx = 0; sx < w; sx += seg) { const off = wave(x0 + sx); g.fillStyle = '#2a2433'; g.fillRect(x0 + sx, y0 - 2 + off, seg, h + 4); g.fillStyle = bg; g.fillRect(x0 + sx, y0 + off, seg, h); }
      for (const [ex, dir] of [[x0, -1], [x0 + w, 1]]) {
        const off = wave(ex);
        g.fillStyle = '#2a2433'; g.beginPath(); g.moveTo(ex, y0 + off + 2); g.lineTo(ex + dir * 16, y0 + off); g.lineTo(ex + dir * 9, y0 + off + h / 2); g.lineTo(ex + dir * 16, y0 + off + h + 2); g.lineTo(ex, y0 + off + h); g.fill();
        g.fillStyle = flag ? bg : look.trim; g.beginPath(); g.moveTo(ex, y0 + off + 4); g.lineTo(ex + dir * 11, y0 + off + 3); g.lineTo(ex + dir * 5, y0 + off + h / 2); g.lineTo(ex + dir * 11, y0 + off + h - 1); g.lineTo(ex, y0 + off + h - 2); g.fill();
      }
      // A short string down to the bird, so you can tell whose it is.
      g.fillStyle = look.stick; g.fillRect(x - 1, y0 + h + 2 + wave(x), 2, headTop - (y0 + h) - 1);
    }
    g.save(); g.textBaseline = 'top';
    if (look.glow && !flag) { g.shadowColor = '#4fd0ff'; g.shadowBlur = 5; }
    g.font = `800 ${8.5 * Z}px Inter, sans-serif`; g.fillStyle = flag ? 'rgba(255,255,255,.85)' : (look.name || look.trim);
    g.fillText(name.toUpperCase(), x0 + 7 * Z / 1.5 * 1.4, y0 + 4 + wave(x));
    g.font = font(look, 11 * Z); g.fillStyle = fg;
    g.fillText(text, x0 + 7 * Z / 1.5 * 1.4, y0 + 4 + 10 * Z + wave(x));
    if (battery != null && (flag === '' || flag === 'out')) {
      g.font = `800 ${8.5 * Z}px Inter, sans-serif`; const bx = x0 + 7 * Z / 1.5 * 1.4 + g.measureText(name.toUpperCase()).width + 6, by = y0 + 5 + wave(x);
      g.shadowBlur = 0; g.fillStyle = '#2a2433'; g.fillRect(bx, by, 14, 8); g.fillRect(bx + 14, by + 2, 2, 4); g.fillStyle = '#fff'; g.fillRect(bx + 1.5, by + 1.5, 11, 5);
      g.fillStyle = battery >= 95 ? '#e5483d' : '#f2b630'; g.fillRect(bx + 1.5, by + 1.5, Math.max(1.5, 11 * (100 - battery) / 100), 5);
    }
    g.restore();
    return { x0, w };
  }

  // Out of juice: the bird turned over onto its back (feet up), X's for eyes, its tongue out. Same as the app.
  function knockedOut(kind, bx, by, W, H) {
    const img = sprites[kind + 'still'], sp = SPECIES[kind]; if (!img.complete || !sp) return;
    const cell = (cx, cy) => [bx + (5 + cx - 3) / 20 * W, by + (8 + cy - 4) / 26 * H];
    const [ox, oy] = cell(8, 10);
    g.save(); g.translate(ox, oy); g.rotate(Math.PI); g.translate(-ox, -oy);
    g.drawImage(img, bx, by, W, H);
    const u = W / 20;
    for (const [ex, ey] of sp.eyes) {
      const [px, py] = cell(ex, ey); g.fillStyle = sp.lid; g.fillRect(px, py, 2 * u, 2 * u); g.fillStyle = '#2a2433';
      for (let k = 0; k < 4; k++) { g.fillRect(px + k * u / 2, py + k * u / 2, u / 2, u / 2); g.fillRect(px + 1.5 * u - k * u / 2, py + k * u / 2, u / 2, u / 2); }
    }
    const [tx, ty] = cell(sp.beak.x + sp.beak.w / 2 - 0.5, sp.beak.y + sp.beak.h); g.fillStyle = '#ff7a9a'; g.fillRect(tx, ty, u, 1.5 * u); g.fillStyle = '#d94f72'; g.fillRect(tx, ty + 1.5 * u, u, u / 2);
    g.restore();
  }
  return { set(ctx, z) { g = ctx; Z = z; }, setBattery(b) { battery = b; }, label, measure, knockedOut, sprites, flock, LOOK, homes };
}
