// Shared pieces of the developer's desktop: terminal and editor windows with plausible agent sessions.
// (Our own generic window design; app names appear only as text in titles and commands.)
'use strict';
const p_ = (s) => [s, TC.path], pr_ = (s) => [s, TC.prompt, 700], tx_ = (s) => [s, TC.txt], dm_ = (s) => [s, TC.dim], tl_ = (s) => [s, TC.tool], ok_ = (s) => [s, TC.ok];
const TERM = { pt: 13, lh: 20 };
// Typed lines: `pre` chars show at once, the rest type from typeAt at `type` chars/s; a caret blinks until caretUntil.
function linesAt(list, T) {
  return list.map((l) => {
    if (l.spin) return { ...l, segs: [[spin(T) + ' ', TC.warn], [l.spin + '…', TC.warn]] };
    if (!l.type) return l;
    const total = l.segs.reduce((n, s) => n + s[0].length, 0), n = Math.min(total, l.pre + Math.max(0, Math.floor((T - l.typeAt) * l.type)));
    let left = n; const segs = l.segs.map(([s, c, w]) => { const part = s.slice(0, Math.max(0, left)); left -= s.length; return [part, c, w]; });
    return { ...l, type: 0, segs, caret: T < (l.caretUntil ?? 1e9) ? l.caret : null };
  });
}
function termWin(id, x, y, w, h, title, openAt, depth, lines) {
  return { id, x, y, w, h, title, depth, openAt, draw(win, ox, oy) { termText(win, ox, oy, linesAt(lines, NOW / 1000), NOW / 1000, TERM); } };
}
// A generic code editor ("<project> — Cursor") with an agent panel on the right. agent: { askAt, ask, typeRate, steps: [[t, text, spin?]] }
const EDITOR_CODE = ['export function search(items, query) {', '  const q = normalize(query);', '  return items', '    .map((it) => [it, score(it.name, q)])', '    .filter(([, s]) => s > 0.4)', '    .sort((a, b) => b[1] - a[1])', '    .map(([it]) => it);', '}'];
function editorWin(id, x, y, w, h, title, openAt, depth, agent) {
  return {
    id, x, y, w, h, title, depth, openAt,
    draw(win, ox, oy) {
      const T = NOW / 1000, X = win.x + ox, Y = win.y + oy;
      g.fillStyle = 'rgba(255,255,255,.025)'; g.fillRect(sx(X), sy(Y + 28), P(150), P(win.h));
      g.font = SANS(11, 600); g.textBaseline = 'middle';
      ['src', '  search', '    index.ts', '    score.ts', '  cart', 'tests'].forEach((f, i) => { g.fillStyle = i === 2 ? '#e3e7f3' : '#7d849c'; g.fillText(f.trim(), sx(X + 14 + (f.length - f.trimStart().length) * 5), sy(Y + 50 + i * 20)); });
      g.font = MONO(11.5);
      EDITOR_CODE.forEach((l, i) => { g.fillStyle = '#4c5470'; g.textAlign = 'right'; g.fillText(String(i + 1), sx(X + 184), sy(Y + 50 + i * 19)); g.textAlign = 'left'; g.fillStyle = i === 0 || i === 7 ? '#c3a6ff' : '#c9d1e6'; g.fillText(l, sx(X + 196), sy(Y + 50 + i * 19)); });
      const ax = X + win.w - 210; g.fillStyle = 'rgba(255,255,255,.04)'; g.fillRect(sx(ax), sy(Y + 28), P(210), P(win.h)); g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(sx(ax), sy(Y + 28), P(0.8), P(win.h));
      g.font = SANS(12, 700); g.fillStyle = '#e3e7f3'; g.fillText('Agent', sx(ax + 14), sy(Y + 46));
      if (T > agent.askAt) {
        const n = Math.max(0, Math.min(agent.ask.length, Math.floor((T - agent.askAt) * agent.typeRate)));
        g.fillStyle = 'rgba(130,140,255,.18)'; rrect(sx(ax + 12), sy(Y + 60), P(186), P(28), P(7)); g.fill();
        g.font = SANS(12, 500); g.fillStyle = '#eef0f8'; const s = agent.ask.slice(0, n); g.fillText(s, sx(ax + 21), sy(Y + 74.5));
        if (n < agent.ask.length) { g.fillStyle = '#eef0f8'; g.fillRect(sx(ax + 22) + g.measureText(s).width, sy(Y + 67), P(1.4), P(15)); }
      }
      g.font = SANS(12, 500);
      agent.steps.forEach(([t, text, sp], i) => {
        if (T < t) return;
        const yy = sy(Y + 108 + i * 21);
        if (sp) { g.fillStyle = TC.warn; g.fillText(spin(T) + ' ' + text, sx(ax + 14), yy); }
        else { g.fillStyle = TC.tool; g.fillText('●', sx(ax + 14), yy); g.fillStyle = '#c9d1e6'; g.fillText(text, sx(ax + 28), yy); }
      });
    },
  };
}
// Stacking: windows open in front in `order`; `raised` (id, at) is brought to the front by a click.
function stackWins(wins, order, T, raised) {
  const ids = order.slice();
  if (raised && T >= raised.at) { ids.splice(ids.indexOf(raised.id), 1); ids.push(raised.id); }
  const open = ids.filter((id) => (wins[id].openAt ?? -1) <= T);
  const front = open.at(-1);
  return open.map((id) => {
    const w = wins[id], k = w.openAt < 0 ? 1 : easeOut(seg(T, w.openAt, w.openAt + 0.22));
    const focus = raised && id === raised.id && T >= raised.at ? seg(T, raised.at, raised.at + 0.18) * (1 - 0.45 * seg(T, raised.at + 0.3, raised.at + 1.5)) : 0;
    return { ...w, alpha: k, scale: 0.94 + 0.06 * k, active: id === front, focus };
  });
}
