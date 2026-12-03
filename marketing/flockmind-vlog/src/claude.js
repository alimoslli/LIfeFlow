// The Claude desktop app (Code mode, fullscreen) for the made-up project "Streaky", drawn over Ali's cleaned app frame
// (plates/claude_base.png: only generic chrome is left). Layout, sizes and colours are measured from his recording.
'use strict';
const CL = { text: '#efefef', body: '#ececec', dim: '#959595', sel: '#393939', bubble: '#202020', dot: '#2f7cf6', spin: '#d97757' };
const SF = (px, w = 400) => `${w} ${px}px Inter, sans-serif`;

function chevronDown(x, y, s, c) { g.save(); g.strokeStyle = c; g.lineWidth = 2.6; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x - s, y - s / 2); g.lineTo(x, y + s / 2); g.lineTo(x + s, y - s / 2); g.stroke(); g.restore(); }
function chevronRight(x, y, s, c) { g.save(); g.strokeStyle = c; g.lineWidth = 2.4; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x - s / 2, y - s); g.lineTo(x + s / 2, y); g.lineTo(x - s / 2, y + s); g.stroke(); g.restore(); }

// The made-up chats of the project (Claude Code sessions), newest first in the sidebar.
const CLAUDE_CHATS = ['Reminders', 'Streak API', 'Fix sync after sleep', 'Home screen widget', 'Design tokens', 'App Store copy'];

// st: { chats: [{name, dot}], sel, title, convo (array of blocks), T, scroll }
function claudeApp(st) {
  g.drawImage(IMG.claude, 0, 0);
  // title
  g.textBaseline = 'middle'; g.font = SF(27, 500); g.fillStyle = CL.text; g.fillText(st.title, 678, 110);
  chevronDown(678 + g.measureText(st.title).width + 28, 110, 8, CL.text);
  // project + chats
  g.font = SF(24, 500); g.fillStyle = CL.dim; g.fillText('Streaky', 36, 641); chevronDown(36 + g.measureText('Streaky').width + 22, 643, 6, CL.dim);
  st.chats.forEach((c, k) => {
    const y = 708 + k * 67.9;
    if (c.name === st.sel) { g.fillStyle = CL.sel; rrect(16, y - 30, 603, 61, 12); g.fill(); [0, 1, 2].forEach((i) => { g.fillStyle = '#d8d8d8'; g.beginPath(); g.arc(575 + i * 12, y, 3.4, 0, 7); g.fill(); }); }
    g.globalAlpha = c.alpha ?? 1;
    g.font = SF(27, 400); g.fillStyle = CL.text; g.fillText(c.name, 36, y + 1);
    if (c.dot && c.name !== st.sel) { g.fillStyle = CL.dot; g.beginPath(); g.arc(587, y, 6, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  });
  // account
  g.fillStyle = '#4f7a5f'; g.beginPath(); g.arc(52, 1869, 20, 0, 7); g.fill(); g.font = SF(20, 500); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText('S', 52, 1870); g.textAlign = 'left';
  g.font = SF(27, 400); g.fillStyle = CL.text; g.fillText('Sam', 88, 1869); const nw = g.measureText('Sam').width; g.font = SF(23, 400); g.fillStyle = CL.dim; g.fillText(' · Max', 88 + nw, 1870);
  // conversation
  g.save(); g.beginPath(); g.rect(645, 156, 2295, 1586); g.clip();
  convo(st.convo, st.T, st.scroll ?? 0);
  g.restore();
  // (the recording's floating writing-assistant button is not drawn: it's someone's own add-on, not part of the app)
}

// ---- the conversation: blocks laid out top-down from y0, revealed by time; it scrolls to keep the newest in view.
const COL = { x: 1064, w: 1313, lh: 42, fs: 29 };
function wrapWords(text, w, font) { g.font = font; const out = []; let line = ''; for (const word of text.split(' ')) { const nx = line ? line + ' ' + word : word; if (g.measureText(nx).width > w && line) { out.push(line); line = word; } else line = nx; } out.push(line); return out; }
// A block: { at, kind: 'p'|'li'|'user'|'tool'|'status'|'gap', text, bold (run-in prefix), cps }
function layout(blocks, T) {
  let y = 0; const out = [];
  for (const b of blocks) {
    if (T < b.at) break;
    const shownChars = b.cps ? Math.floor((T - b.at) * b.cps) : 1e9;
    if (b.kind === 'gap') { y += b.h ?? 30; continue; }
    if (b.kind === 'user') {
      const ls = wrapWords(b.text, 1180, SF(COL.fs)); const h = ls.length * COL.lh + 58; y += 24;
      out.push({ b, y, h, ls, shownChars }); y += h + 52; continue;
    }
    if (b.kind === 'tool' || b.kind === 'status') { out.push({ b, y, h: COL.lh, ls: [b.text], shownChars }); y += COL.lh + 18; continue; }
    const indent = b.kind === 'li' ? 46 : 0, full = (b.bold ? b.bold + ' ' : '') + b.text;
    const ls = wrapWords(full, COL.w - indent, SF(COL.fs)); out.push({ b, y, h: ls.length * COL.lh, ls, shownChars, indent });
    y += ls.length * COL.lh + (b.kind === 'li' ? 8 : 28);
  }
  return { items: out, bottom: y };
}
const CONVO_TOP = 190, CONVO_BOTTOM = 1690;
function convoScroll(blocks, T) { // smoothed: the average of the target over the last 0.3 s (deterministic per frame)
  let s = 0; const N = 8; for (let i = 0; i < N; i++) { const L = layout(blocks, T - i * 0.04); s += Math.max(0, CONVO_TOP + L.bottom - CONVO_BOTTOM); } return s / N;
}
function convo(blocks, T, extra) {
  const L = layout(blocks, T), off = CONVO_TOP - convoScroll(blocks, T) - extra;
  g.textBaseline = 'alphabetic';
  for (const it of L.items) {
    const y = off + it.y, b = it.b; if (y > 1760 || y + it.h < 140) continue;
    let left = it.shownChars;
    if (b.kind === 'user') {
      g.fillStyle = CL.bubble; rrect(1286, y, 1241, it.h, 26); g.fill();
      it.ls.forEach((l, k) => { g.font = SF(COL.fs); g.fillStyle = CL.body; g.fillText(l, 1318, y + 50 + k * COL.lh); });
      continue;
    }
    if (b.kind === 'tool') { g.font = SF(COL.fs); g.fillStyle = CL.dim; g.fillText(b.text, COL.x, y + 30); chevronRight(COL.x + g.measureText(b.text).width + 22, y + 20, 7, CL.dim); if (b.diff) { const x0 = COL.x + g.measureText(b.text).width + 46; g.fillStyle = '#5fb87a'; g.fillText(b.diff[0], x0, y + 30); g.fillStyle = '#e06c6c'; g.fillText(b.diff[1], x0 + g.measureText(b.diff[0] + ' ').width, y + 30); } continue; }
    if (b.kind === 'status') {
      if (b.until != null && T > b.until) continue;
      const pulse = 0.55 + 0.45 * Math.sin(T * 6); g.fillStyle = CL.spin; g.globalAlpha = pulse; g.beginPath(); g.arc(COL.x + 19, y + 20, 5, 0, 7); g.fill(); g.globalAlpha = 1;
      g.font = SF(COL.fs); g.fillStyle = CL.body; g.fillText(b.text, COL.x + 63, y + 30); const w1 = g.measureText(b.text + ' ').width;
      g.fillStyle = CL.dim; g.fillText(`${b.rest ?? ''}${Math.max(1, Math.floor(T - b.at + (b.t0 ?? 3)))}s`, COL.x + 63 + w1, y + 30); continue;
    }
    if (b.kind === 'li') { g.fillStyle = CL.body; g.beginPath(); g.arc(COL.x + 22, y + 21, 4.2, 0, 7); g.fill(); }
    it.ls.forEach((l, k) => {
      if (left <= 0) return; const part = l.slice(0, Math.max(0, left)); left -= l.length + 1;
      let x = COL.x + (it.indent ?? 0); const by = y + 30 + k * COL.lh;
      if (k === 0 && b.bold) { const bw = b.bold; g.font = SF(COL.fs, 650); g.fillStyle = '#ffffff'; const p1 = part.slice(0, bw.length); g.fillText(p1, x, by); x += g.measureText(p1).width; g.font = SF(COL.fs); g.fillStyle = CL.body; g.fillText(part.slice(bw.length), x, by); }
      else { g.font = SF(COL.fs); g.fillStyle = CL.body; g.fillText(part, x, by); }
    });
  }
}

// The open chat ("Reminders"): Sam building reminders for the habit app with Claude Code. at = seconds on the clip clock.
function remindersConvo(t0 = -100, rate = 1) {
  const A = (s) => t0 + s * rate;
  return [
    { at: -999, kind: 'p', text: 'The reminder sheet now saves the time per habit, and the "Skip today" button keeps the streak intact.' },
    { at: -999, kind: 'tool', text: 'Edited 3 files', diff: ['+84', '−12'] },
    { at: -999, kind: 'p', bold: 'What changed:', text: '' },
    { at: -999, kind: 'li', bold: 'ReminderSheet.tsx', text: 'has a time picker and a weekday row.' },
    { at: -999, kind: 'li', bold: 'useReminders.ts', text: 'schedules one local notification per habit and clears it when the habit is done for the day.' },
    { at: -999, kind: 'li', bold: 'streak.ts', text: 'counts a skipped day as kept, so a reminder never breaks a streak.' },
    { at: -999, kind: 'p', text: 'All 46 tests pass. One thing to decide: should a reminder repeat if the habit is still open an hour later?' },
    { at: -999, kind: 'user', text: 'Yes, once, an hour later. Then build the quiet hours setting: no reminders between 10 PM and 7 AM unless the user turns it off.' },
    { at: A(0), kind: 'tool', text: 'Read 4 files' },
    { at: A(1.2), kind: 'p', text: 'Got it. I\'ll add one follow-up reminder an hour later, then a quiet hours setting with a sensible default.', cps: 70 },
    { at: A(3.4), kind: 'tool', text: 'Edited useReminders.ts', diff: ['+31', '−4'] },
    { at: A(4.6), kind: 'tool', text: 'Edited QuietHours.tsx', diff: ['+67', '−0'] },
    { at: A(5.8), kind: 'p', bold: 'Quiet hours:', text: 'a switch in Settings, on by default, from 10 PM to 7 AM. A reminder that lands inside them moves to 7 AM.', cps: 70 },
    { at: A(8.0), kind: 'tool', text: 'Ran 2 commands' },
    { at: A(9.0), kind: 'li', text: 'Added tests for a reminder at 11:30 PM (moves to 7 AM) and a habit done before its follow-up (no second reminder).', cps: 70 },
    { at: A(10.8), kind: 'li', text: 'Checked daylight saving: the March and November changes keep the same local times.', cps: 70 },
    { at: A(12.4), kind: 'status', text: 'Running the tests', t0: 2 },
  ];
}
